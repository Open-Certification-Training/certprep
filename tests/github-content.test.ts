import test from "node:test";
import assert from "node:assert/strict";
import { adaptGithubQuestions, githubObjectives, githubPackRevision, getGithubQuestionPack } from "../src/lib/content/github";
import { inDomain } from "../src/features/practice/selection";
import { createRepositoryCache } from "../server/content/cache";
import { config } from "../src/lib/config";
import { QuestionSchema } from "../src/lib/content/schema";
import { getExamBundle, getQuestionPack } from "../src/lib/content/client";
import { createSession, answerQuestion, completeSession, ensureSessionPack } from "../src/features/practice/engine";

const repo = "https://github.com/Open-Certification-Training/network-plus";
const path = "N10-009/en/1.0-Example-Domain/1.1-Example-Objective/Example.json";
const source = [{ questionText: "Synthetic test question?", answerOptions: ["One", "Two", "Three"], correctAnswers: [0, 2] }];

test("repository answer indexes stay attached to options through shuffle, scoring and missing explanations", () => {
  const questions = adaptGithubQuestions(path, source);
  assert.equal(questions[0].kind, "multiple-choice");
  assert.deepEqual(questions[0].correctOptionIds, ["option-0", "option-2"]);
  assert.equal(questions[0].objectiveId, "1.1");
  assert.equal(questions[0].objectiveTitle, "Example Objective");
  assert.deepEqual(questions[0].domain, { id: "1.0", title: "Example Domain" });
  assert.equal(questions[0].explanation, undefined);
  assert.equal(QuestionSchema.parse({ ...questions[0], explanation: "An explanation has not been provided for this question." }).explanation, undefined);
  const exam = { id: "network-plus-n10-009", title: "Network+", code: "N10-009", provider: "CompTIA" };
  const pack = { schemaVersion: 1 as const, examId: exam.id, revision: "test", questions, sourceUrl: `${repo}/tree/${"a".repeat(40)}/N10-009/en` };
  let session = createSession(exam, pack, "quiz", { random: () => 0 });
  session = answerQuestion(session, pack, questions[0].id, ["option-2", "option-0"]);
  assert.equal(completeSession(session, pack).outcomes[0].correct, true);
  assert.deepEqual(completeSession(session, pack).outcomes[0].domain, questions[0].domain);
  const tf = adaptGithubQuestions(path, [{ questionType: "true-false", questionText: "A synthetic statement.", answerOptions: ["True", "False"], correctAnswers: 1, explanation: "Example explanation." }]);
  assert.equal(tf[0].kind, "single-choice");
  assert.equal(tf[0].explanation, "Example explanation.");
});

test("secondary objectives resolve to objectives in the tree and add the question to their domains", () => {
  const other = "N10-009/en/2.0-Other-Domain/2.3-Other-Objective/Other.json";
  const objectives = githubObjectives([path, other]);
  const [question] = adaptGithubQuestions(path, [{ ...source[0], secondaryObjectives: ["2.3", "1.1", "9.9"] }], objectives);
  assert.deepEqual(question.secondaryObjectives, [{ id: "2.3", title: "Other Objective", domain: { id: "2.0", title: "Other Domain" } }]);
  assert.equal(question.objectiveId, "1.1");
  assert.ok(QuestionSchema.safeParse(question).success);
  const [plain] = adaptGithubQuestions(path, source, objectives);
  assert.equal("secondaryObjectives" in plain, false);
  assert.deepEqual(["1.0", "2.0", "3.0", undefined].map(domain => inDomain(question, domain)), [true, true, false, true]);
  assert.deepEqual(["1.0", "2.0"].map(domain => inDomain(plain, domain)), [true, false]);
  const exam = { id: "network-plus-n10-009", title: "Network+", code: "N10-009", provider: "CompTIA" };
  const pack = { schemaVersion: 1 as const, examId: exam.id, revision: "test", questions: [question], sourceUrl: `${repo}/tree/${"a".repeat(40)}/N10-009/en` };
  const session = answerQuestion(createSession(exam, pack, "quiz", { random: () => 0 }), pack, question.id, ["option-0", "option-2"]);
  assert.deepEqual(completeSession(session, pack).outcomes.map(outcome => outcome.objectiveId), ["1.1"]);
  assert.throws(() => adaptGithubQuestions(path, [{ ...source[0], secondaryObjectives: ["Routing"] }], objectives), /Unsupported question/);
});

test("mixed repository JSON is identified by its contents regardless of filename", async context => {
  const revision = "b".repeat(40);
  const base = path.slice(0, path.lastIndexOf("/") + 1);
  const documents = new Map<string, unknown>([
    ["scope.json", source],
    ["AnyTopic.json", { "@context": "https://schema.org", "@type": "LearningResource", mentions: [{ "@type": "DefinedTerm", name: "Example", alternateName: "EX" }] }],
    ["AnotherTopic.json", { "@context": "https://schema.org", "@type": "LearningResource", hasPart: [{ "@type": "LearningResource", name: "A skill", teaches: ["Identify an example."] }] }],
  ]);
  context.mock.method(globalThis, "fetch", async (url: string) => {
    if (url.startsWith("https://api.github.com/")) {
      return Response.json({ truncated: false, tree: Array.from(documents.keys(), name => ({ type: "blob", mode: "100644", path: base + name })) });
    }
    return Response.json(documents.get(url.slice(url.lastIndexOf("/") + 1)));
  });
  const packUrl = `${repo}/tree/${revision}/N10-009/en`;
  const pack = await getGithubQuestionPack(packUrl);
  assert.deepEqual(pack.questions.map(question => question.id), [base + "scope.json#0"]);
  documents.delete("scope.json");
  await assert.rejects(getGithubQuestionPack(packUrl), { kind: "empty" });
  documents.set("invalid.json", { questionText: "A bare question is invalid." });
  await assert.rejects(getGithubQuestionPack(packUrl), { kind: "format" });
});

test("malformed repository questions are rejected instead of producing incorrect scoring", () => {
  for (const correctAnswers of [[3], [0, 0], [], -1]) {
    assert.throws(() => adaptGithubQuestions(path, [{ ...source[0], correctAnswers }]), /Unsupported question/);
  }
  assert.throws(() => adaptGithubQuestions(path, [{ ...source[0], questionType: "true-false" }]), /Unsupported question/);
  assert.throws(() => adaptGithubQuestions(path, [{ ...source[0], answerOptions: ["Same", "Same"] }]), /Unsupported question/);
});

test("publisher difficulty survives content normalization without inventing missing ratings", () => {
  for (const difficulty of ["easy", "medium", "hard"] as const) {
    const question = QuestionSchema.parse(adaptGithubQuestions(path, [{ ...source[0], difficulty }])[0]);
    assert.equal(question.difficulty, difficulty);
    assert.equal(question.generation, undefined);
  }
  assert.equal(QuestionSchema.parse(adaptGithubQuestions(path, source)[0]).difficulty, undefined);
  assert.throws(() => adaptGithubQuestions(path, [{ ...source[0], difficulty: "impossible" }]), /Unsupported question/);
});

test("GitHub discovery pins an actual commit and saved sessions reload that revision", async context => {
  const revision = "b".repeat(40);
  const calls: string[] = [];
  context.mock.method(globalThis, "fetch", async (url: string) => {
    calls.push(url);
    if (url.endsWith("/commits/main")) return Response.json({ sha: revision });
    if (url.includes("/git/trees/")) return Response.json({ truncated: false, tree: [{ path, type: "blob", mode: "100644" }, { path: "schema.json", type: "blob", mode: "100644" }] });
    assert.ok(url.startsWith(`https://raw.githubusercontent.com/Open-Certification-Training/network-plus/${revision}/`));
    return Response.json(source);
  });
  const cache = createRepositoryCache();
  const bundle = await cache.getCurrent();
  assert.equal(bundle.pack.revision, revision);
  assert.equal(bundle.exam.packUrl, `${repo}/tree/${revision}/N10-009/en`);
  const session = createSession(bundle.exam, bundle.pack, "quiz");
  const saved = await cache.getPack(githubPackRevision(session.packUrl)!);
  ensureSessionPack(session, saved);
  assert.equal(calls.length, 3, "Server navigation reuses a validated immutable pack");
});

test("immutable saved GitHub links load independently of the current main branch", async context => {
  const revision = "c".repeat(40);
  const previous = config.contentApiUrl; config.contentApiUrl = "https://app.example/api/content";
  context.after(() => { config.contentApiUrl = previous; });
  context.mock.method(globalThis, "fetch", async (url: string) => {
    assert.equal(url, `https://app.example/api/content/network-plus-n10-009/${revision}`);
    return Response.json({ schemaVersion: 1, examId: "network-plus-n10-009", revision, questions: adaptGithubQuestions(path, source) });
  });
  const pack = await getQuestionPack(`${repo}/tree/${revision}/N10-009/en`);
  assert.equal(pack.revision, revision);
  assert.equal(githubPackRevision(`${repo}/tree/main/N10-009/en`), undefined);
  assert.equal(githubPackRevision(`https://example.com/tree/${revision}/N10-009/en`), undefined);
});

test("partial indexes and unsupported sources fail without guessing a question bank", async context => {
  context.mock.method(globalThis, "fetch", async () => Response.json({ truncated: true, tree: [] }));
  await assert.rejects(getGithubQuestionPack(`${repo}/tree/${"d".repeat(40)}/N10-009/en`), /incomplete/);
  await assert.rejects(getExamBundle("https://example.com/repo", null, "github-network-plus-v1"), /Configure the public/);
  await assert.rejects(getExamBundle(repo, "different-exam", "github-network-plus-v1"), /could not be found/);
});

test("browser discovery uses the server cache and rejects mismatched cached bundles", async context => {
  const revision = "e".repeat(40);
  const packUrl = `${repo}/tree/${revision}/N10-009/en`;
  const pack = { schemaVersion: 1, examId: "network-plus-n10-009", revision, questions: adaptGithubQuestions(path, source) };
  const exam = { id: pack.examId, title: "Network+", code: "N10-009", provider: "CompTIA", packUrl };
  const previous = config.contentApiUrl; config.contentApiUrl = "https://app.example/api/content/";
  context.after(() => { config.contentApiUrl = previous; });
  const mock = context.mock.method(globalThis, "fetch", async (url: string) => {
    assert.equal(url, `https://app.example/api/content/${exam.id}`);
    return Response.json({ exam, pack });
  });
  const bundle = await getExamBundle(repo, exam.id, "github-network-plus-v1");
  assert.equal(bundle.pack.sourceUrl, packUrl);
  assert.equal(mock.mock.callCount(), 1);
  mock.mock.mockImplementation(async () => Response.json({ exam, pack: { ...pack, revision: "f".repeat(40) } }));
  await assert.rejects(getExamBundle(repo, exam.id, "github-network-plus-v1"), /inconsistent/);
  await assert.rejects(getQuestionPack(packUrl), /revision/);
});
