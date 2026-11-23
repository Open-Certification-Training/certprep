import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { generateQuestions, validateDraft, GENERATION_PROMPT_VERSION } from "../server/generation/service";
import { createGenerationHandler } from "../server/generation/http";
import { GeneratedPackSchema, GenerationRequestSchema, duplicatePrompt } from "../src/lib/generation/schema";
import { createSession, answerQuestion, completeSession, ensureSessionPack } from "../src/features/practice/engine";
import { sessionPack, unseenQuestions } from "../src/features/practice/selection";
import { prepareSessionQuestions } from "../src/features/practice/prepare-session";
import { createProgressStore, STORAGE_KEY } from "../src/lib/storage/progress";
import { readGeneratedPacks, saveGeneratedPack, GENERATED_STORAGE_KEY } from "../src/lib/storage/generated";
import { exam, pack, MemoryStorage, session } from "./helpers";

const domain = { id: "1.0", title: "Example domain" };
const source = { ...pack, revision: "a".repeat(40), questions: pack.questions.slice(0, 2).map((question, index) => ({ ...question, domain, objectiveId: `1.${index + 1}` })) };
const request = GenerationRequestSchema.parse({ examId: exam.id, revision: source.revision, domainId: "1.0" });
const draft = { questions: [
  { objectiveId: "1.1", prompt: "Which route takes precedence when a router finds several matching routes?", options: ["The longest prefix", "The shortest prefix", "The oldest entry", "The largest metric"], correctAnswerIndex: 0, difficulty: "easy" as const, explanation: "The route with the longest matching prefix is the most specific destination route." },
  { objectiveId: "1.1", prompt: "What information does an ARP request resolve on an Ethernet network?", options: ["A MAC address", "A TCP port", "A DNS record", "A VLAN name"], correctAnswerIndex: 0, difficulty: "easy" as const, explanation: "ARP maps an IPv4 address on the local Ethernet network to the corresponding MAC address." },
  { objectiveId: "1.2", prompt: "Which DNS record associates a hostname with an IPv6 address?", options: ["AAAA", "MX", "TXT", "CNAME"], correctAnswerIndex: 0, difficulty: "easy" as const, explanation: "An AAAA record maps a hostname directly to a 128-bit IPv6 address." },
  { objectiveId: "1.2", prompt: "Why does a DNS resolver retain responses until their time to live expires?", options: ["To reduce repeated lookups", "To encrypt queries", "To allocate IP addresses", "To advertise routes"], correctAnswerIndex: 0, difficulty: "easy" as const, explanation: "Caching valid responses reduces latency and the number of requests sent to upstream DNS servers." },
] };
const validFetch = async () => Response.json({ done: true, message: { content: JSON.stringify(draft) } });

test("starting exhausted domains automatically replenishes them while unused questions skip generation", async () => {
  const history = { attempts: [], sessions: {}, answered: source.questions.map(question => ({ examId: source.examId, revision: source.revision, questionId: question.id })) };
  const generated = validateDraft(JSON.stringify(draft), request, source, "gemma4:31b").questions;
  let calls = 0;
  const generate = async (domainId: string) => { calls++; assert.equal(domainId, "1.0"); return generated; };
  assert.deepEqual(await prepareSessionQuestions(source, history, [], "1.0", generate), generated);
  assert.equal(calls, 1);
  assert.deepEqual(await prepareSessionQuestions(source, history, generated, "1.0", generate), generated);
  assert.equal(calls, 1, "Unused generated questions are used before another cloud request");
  assert.deepEqual(await prepareSessionQuestions(source, { ...history, answered: [] }, [], undefined, generate), source.questions);
  assert.equal(calls, 1, "Unused source questions do not trigger generation");
});

test("all-domain starts refill one domain automatically and selected domains remain scoped", async () => {
  const other = { ...source.questions[0], id: "other-domain-question", domain: { id: "2.0", title: "Other domain" } };
  const multiDomain = { ...source, questions: [...source.questions, other] };
  const history = { attempts: [], sessions: {}, answered: source.questions.map(question => ({ examId: source.examId, revision: source.revision, questionId: question.id })) };
  let calls = 0;
  const generate = async (domainId: string) => { calls++; return [{ ...other, id: "new-question", domain: { id: domainId, title: "Replenished domain" } }]; };
  const selected = await prepareSessionQuestions(multiDomain, history, [], "1.0", generate);
  assert.equal(selected[0].domain?.id, "1.0");
  assert.equal(calls, 1, "A selected exhausted domain replenishes even if another domain has unused questions");
  assert.deepEqual(await prepareSessionQuestions(multiDomain, history, [], undefined, generate), [other]);
  assert.equal(calls, 1);
  history.answered.push({ examId: source.examId, revision: source.revision, questionId: other.id });
  const all = await prepareSessionQuestions(multiDomain, history, [], undefined, generate);
  assert.ok(["1.0", "2.0"].includes(all[0].domain!.id));
  assert.equal(calls, 2, "All domains triggers only one replenishment request per start");
});

test("automatic generation failures do not retry or change history", async () => {
  const history = { attempts: [], sessions: {}, answered: source.questions.map(question => ({ examId: source.examId, revision: source.revision, questionId: question.id })) };
  const before = structuredClone(history);
  let calls = 0;
  await assert.rejects(prepareSessionQuestions(source, history, [], "1.0", async () => { calls++; throw new Error("Unavailable"); }), /Unavailable/);
  assert.equal(calls, 1);
  assert.deepEqual(history, before);
});

test("generated batches cover every topic with provenance and reject incomplete, wrong, or duplicate data", () => {
  const result = validateDraft(JSON.stringify(draft), request, source, "gemma4:31b");
  assert.equal(result.questions.length, 4);
  assert.equal(new Set(result.questions.map(question => question.id)).size, 4);
  assert.ok(result.questions.every(question => question.generation?.model === "gemma4:31b" && question.domain?.id === "1.0"));
  for (const questions of [draft.questions.slice(1), [...draft.questions, draft.questions[0]], draft.questions.map((q,i) => i ? q : {...q, correctAnswerIndex: 4}), draft.questions.map((q,i) => i ? q : {...q, objectiveId: "99.9"}), draft.questions.map((q,i) => i ? q : {...q, prompt: source.questions[0].prompt})]) {
    assert.throws(() => validateDraft(JSON.stringify({ questions }), request, source, "gemma4:31b"));
  }
  assert.throws(() => validateDraft(JSON.stringify(draft), { ...request, avoidPrompts: [draft.questions[0].prompt] }, source, "gemma4:31b"));
  assert.equal(duplicatePrompt("WHICH route takes precedence, when a router finds several matching routes?", [draft.questions[0].prompt]), true);
});

test("cloud calls use the fixed endpoint and server key, omit unsupported format, and repair invalid output once", async () => {
  let calls = 0;
  const result = await generateQuestions(request, source, { apiKey: "test-secret", model: "gemma4:31b", fetchImpl: async (url, init) => {
    assert.equal(url, "https://ollama.com/api/chat");
    assert.equal((init?.headers as Record<string,string>).Authorization, "Bearer test-secret");
    const body = JSON.parse(init?.body as string);
    assert.equal(body.model, "gemma4:31b"); assert.equal(body.stream, false); assert.equal(body.format, undefined);
    assert.match(body.messages[0].content, /difficulty \(easy, medium, or hard\)/);
    calls++;
    return Response.json({ done: true, message: { content: calls === 1 ? "not JSON" : JSON.stringify(draft) } });
  } });
  assert.equal(calls, 2); assert.equal(result.questions.length, 4);
  await assert.rejects(generateQuestions(request, source, { apiKey: "test-secret", model: "gemma4:31b", fetchImpl: async () => Response.json({ error: "test-secret" }, {status: 401}) }), error => error instanceof Error && !error.message.includes("test-secret"));
  calls = 0;
  await assert.rejects(generateQuestions(request, source, { apiKey: "test-secret", model: "gemma4:31b", fetchImpl: async () => { calls++; return Response.json({ done:true, message:{ content:"bad" } }); } }), /validation/);
  assert.equal(calls, 2);
});

test("new AI batches validate difficulty and preserve provenance while older saved batches remain usable", () => {
  const questions = draft.questions.map((question, index) => ({ ...question, difficulty: (["easy", "medium", "hard"] as const)[index % 3] }));
  const generated = validateDraft(JSON.stringify({ questions }), request, source, "gemma4:31b");
  assert.deepEqual(generated.questions.map(question => question.difficulty), ["easy", "medium", "hard", "easy"]);
  assert.ok(generated.questions.every(question => question.generation?.promptVersion === GENERATION_PROMPT_VERSION));
  for (const difficulty of [undefined, "unknown", 3]) {
    assert.throws(() => validateDraft(JSON.stringify({ questions: questions.map((question, index) => index ? question : { ...question, difficulty }) }), request, source, "gemma4:31b"));
  }
  const legacy = structuredClone(generated);
  for (const question of legacy.questions) { delete question.difficulty; delete question.generation!.promptVersion; }
  assert.ok(GeneratedPackSchema.safeParse(legacy).success, "Older saved questions remain unrated without breaking sessions");
});

test("answered questions stay excluded after abandoning a session, with revision and domain boundaries", () => {
  const storage = new MemoryStorage(); const store = createProgressStore(); store.initialize(storage);
  let active = createSession(exam, source, "quiz");
  active = answerQuestion(active, source, source.questions[0].id, source.questions[0].correctOptionIds);
  // Simulate an older saved session without the answered-question ledger.
  storage.setItem(STORAGE_KEY, JSON.stringify({ version: 1, sessions: { [exam.id]: active }, attempts: [] }));
  store.refresh();
  store.saveActiveSession(createSession(exam, source, "quiz"));
  const saved = store.getSnapshot().data;
  assert.deepEqual(unseenQuestions(source, saved).map(question => question.id), [source.questions[1].id]);
  assert.equal(unseenQuestions(source, saved, [], "other").length, 0);
  assert.equal(unseenQuestions({ ...source, revision: "new-revision" }, saved).length, 2);
  const fresh = createProgressStore(); fresh.initialize(storage);
  assert.equal(unseenQuestions(source, fresh.getSnapshot().data).length, 1);
});

test("generated sessions survive reload, score, and retain content without fetching the original pack", () => {
  const generated = validateDraft(JSON.stringify(draft), request, source, "gemma4:31b");
  const generatedOnly = { ...source, questions: generated.questions };
  let active = createSession(exam, generatedOnly, "quiz");
  const storage = new MemoryStorage(); const store = createProgressStore(); store.initialize(storage); store.saveActiveSession(active);
  const restored = createProgressStore(); restored.initialize(storage);
  active = restored.getSnapshot().data.sessions[exam.id];
  const recovered = sessionPack(active);
  ensureSessionPack(active, recovered);
  for (const question of recovered.questions) active = answerQuestion(active, recovered, question.id, question.correctOptionIds);
  const finished = completeSession(active, recovered);
  assert.ok(finished.outcomes.every(outcome => outcome.correct && outcome.domain?.id === "1.0"));
  restored.saveAttempt(finished);
  assert.equal(restored.getSnapshot().data.attempts[0].generatedQuestions?.length, 4);
  assert.equal(restored.getSnapshot().data.attempts[0].generatedQuestions?.[0].difficulty, "easy");
  assert.equal(restored.getSnapshot().data.attempts[0].generatedQuestions?.[0].generation?.promptVersion, GENERATION_PROMPT_VERSION);
  assert.throws(() => sessionPack(session()), /original question pack/);
});

test("generated libraries preserve unreadable data and retain a usable batch when storage is full", () => {
  const generated = validateDraft(JSON.stringify(draft), request, source, "gemma4:31b");
  const storage = new MemoryStorage();
  saveGeneratedPack(storage, [], generated);
  assert.equal(readGeneratedPacks(storage)[0].questions.length, 4);
  storage.setItem(GENERATED_STORAGE_KEY, "unreadable");
  assert.throws(() => saveGeneratedPack(storage, [], generated));
  assert.equal(storage.getItem(GENERATED_STORAGE_KEY), "unreadable");
  const result = saveGeneratedPack({ getItem: () => null, setItem: () => { throw new Error("quota"); } }, [], generated);
  assert.equal(result.packs.length, 1); assert.ok(result.warning);
});

test("generation HTTP endpoint enforces origin, schema, quota, and cache without exposing credentials", async context => {
  let calls = 0;
  const server = createServer(createGenerationHandler({ apiKey: "test-secret", model: "gemma4:31b", origins: ["https://app.certprep.org"], maxPerHour: 1, loadPack: async () => source, fetchImpl: async () => { calls++; return validFetch(); } }));
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  context.after(() => new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve())));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const post = (data: unknown, origin = "https://app.certprep.org") => fetch(`${base}/api/generation/questions`, { method: "POST", headers: { Origin: origin, "Content-Type": "application/json" }, body: JSON.stringify(data) });
  assert.equal((await post(request, "https://other.example")).status, 403);
  assert.equal((await post({ ...request, model: "arbitrary-model" })).status, 400);
  const response = await post(request); assert.equal(response.status, 200);
  const body = await response.text(); assert.ok(!body.includes("test-secret"));
  assert.equal((await post(request)).status, 200); assert.equal(calls, 1, "Identical retries reuse the validated batch");
  assert.equal((await post({ ...request, avoidPrompts: ["A previously generated question"] })).status, 429);
});
