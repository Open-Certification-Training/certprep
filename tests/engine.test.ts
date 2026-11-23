import test from "node:test";
import assert from "node:assert/strict";
import { answerQuestion, checkQuestion, completeSession, createSession, ensureSessionPack, isCorrect, score, sessionDeadline, shuffled } from "../src/features/practice/engine";
import { QuestionSchema } from "../src/lib/content/schema";
import { AttemptSchema, SessionSchema } from "../src/features/practice/types";
import { exam, pack, session, completedPractice } from "./helpers";

test("shuffling retains answer identity, leaves source data unchanged, and survives serialization", () => {
  const source = ["a","b","c"];
  const order = shuffled(source, () => 0);
  assert.deepEqual(source, ["a","b","c"]);
  assert.deepEqual(order, ["b","c","a"]);
  const original = session();
  const restored = SessionSchema.parse(JSON.parse(JSON.stringify(original)));
  assert.deepEqual(restored.optionOrder, original.optionOrder);
  assert.deepEqual(restored.questionIds, original.questionIds);
  ensureSessionPack(restored, pack);
});

test("quiz grading uses stable option IDs, not shuffled display positions", () => {
  let active = session();
  for (const question of pack.questions) active = answerQuestion(active, pack, question.id, question.correctOptionIds);
  active = answerQuestion(active, pack, "preview-dns", ["dhcp"]);
  assert.deepEqual(score(completeSession(active, pack)), { correct: 2, total: 3, percent: 67 });
  assert.equal(active.checkedQuestionIds.length, 0);
});

test("practice answers lock only after checking; quizzes remain editable", () => {
  let practice = answerQuestion(session("practice"), pack, "preview-dns", ["dhcp"]);
  practice = checkQuestion(practice, "preview-dns");
  assert.deepEqual(answerQuestion(practice, pack, "preview-dns", ["dns"]).responses["preview-dns"], ["dhcp"]);
  let quiz = answerQuestion(session(), pack, "preview-dns", ["dhcp"]);
  quiz = answerQuestion(quiz, pack, "preview-dns", ["dns"]);
  assert.deepEqual(quiz.responses["preview-dns"], ["dns"]);
  assert.equal(score(completedPractice()).percent, 100);
});

test("incomplete sessions and changed content revisions are rejected", () => {
  assert.throws(() => completeSession(session(), pack), /every question/);
  assert.throws(() => ensureSessionPack(session(), { ...pack, revision: "different" }), /saved version/);
  assert.throws(() => answerQuestion(session(), pack, "preview-dns", ["unknown"]), /valid answer/);
});

test("multiple-choice scoring requires the exact set, independent of order", () => {
  const question = QuestionSchema.parse({ ...pack.questions[0], kind: "multiple-choice", correctOptionIds: ["gateway", "hostname"] });
  assert.equal(isCorrect(question, ["hostname", "gateway"]), true);
  assert.equal(isCorrect(question, ["gateway"]), false);
  assert.equal(isCorrect(question, ["gateway", "hostname", "display"]), false);
  assert.equal(isCorrect(question, ["gateway", "gateway"]), false);
});

test("invalid content with duplicate IDs or missing correct answers is rejected", () => {
  assert.equal(QuestionSchema.safeParse({ ...pack.questions[0], correctOptionIds: ["missing"] }).success, false);
  assert.equal(QuestionSchema.safeParse({ ...pack.questions[0], options: [pack.questions[0].options[0], pack.questions[0].options[0]] }).success, false);
});

test("quiz options cap the question count and set a deadline; practice ignores the time limit", () => {
  const now = "2026-11-01T12:00:00.000Z";
  const quiz = createSession(exam, pack, "quiz", { now, count: 2, timeLimitMinutes: 15, random: () => 0.25 });
  assert.equal(quiz.questionIds.length, 2);
  assert.equal(sessionDeadline(quiz), Date.parse(now) + 15 * 60_000);
  SessionSchema.parse(quiz);
  const practice = createSession(exam, pack, "practice", { now, timeLimitMinutes: 15, random: () => 0.25 });
  assert.equal(practice.timeLimitMinutes, undefined);
  assert.equal(sessionDeadline(practice), null);
});

test("a timed-out quiz scores unanswered questions as incorrect and stays valid", () => {
  let quiz = createSession(exam, pack, "quiz", { now: "2026-11-01T12:00:00.000Z", timeLimitMinutes: 10, random: () => 0.25 });
  const [first] = quiz.questionIds;
  quiz = answerQuestion(quiz, pack, first, pack.questions.find(question => question.id === first)!.correctOptionIds);
  assert.throws(() => completeSession(quiz, pack), /Answer every question/);
  const attempt = completeSession(quiz, pack, "2026-11-01T12:10:00.000Z", { timedOut: true });
  assert.equal(attempt.timedOut, true);
  assert.deepEqual(score(attempt), { correct: 1, total: pack.questions.length, percent: Math.round(100 / pack.questions.length) });
  AttemptSchema.parse(JSON.parse(JSON.stringify(attempt)));
  assert.throws(() => completeSession(session(), pack, undefined, { timedOut: true }), /timed quiz/);
});
