import test from "node:test";
import assert from "node:assert/strict";
import { AttemptSchema, type Attempt } from "../src/features/practice/types";
import { summarizeProgress } from "../src/features/progress/statistics";
import { createProgressStore, STORAGE_KEY } from "../src/lib/storage/progress";
import { completed, exam, MemoryStorage } from "./helpers";

type Outcome = Attempt["outcomes"][number];
const fundamentals = { id: "1.0", title: "Network fundamentals" };
const services = { id: "3.0", title: "Network services" };
function outcome(questionId: string, objectiveId: string, correct: boolean, domain = fundamentals): Outcome {
  return { questionId, objectiveId, objectiveTitle: `Topic ${objectiveId}`, domain, correct };
}
function attempt(id: string, outcomes: Outcome[], overrides: Partial<Attempt> = {}): Attempt {
  return AttemptSchema.parse({
    ...completed(id),
    questionIds: outcomes.map(item => item.questionId),
    optionOrder: Object.fromEntries(outcomes.map(item => [item.questionId, ["right", "wrong"]])),
    responses: Object.fromEntries(outcomes.map(item => [item.questionId, [item.correct ? "right" : "wrong"]])),
    outcomes, ...overrides,
  });
}

test("accuracy counts answers across sessions, separating modes and exams", () => {
  const records = [
    attempt("short", [outcome("q1", "1.1", true)]),
    attempt("long", [outcome("q1", "1.1", false), outcome("q2", "1.1", false), outcome("q3", "3.1", false, services)]),
    attempt("practice", [outcome("q1", "1.1", true)], { mode: "practice" }),
    attempt("other-exam", [outcome("q1", "1.1", true)], { exam: { ...exam, id: "other-exam" } }),
  ];
  const stats = summarizeProgress(records, exam.id, "quiz");
  assert.equal(stats.overall.total, 4, "Repeated answers count as attempts, not unique questions");
  assert.equal(stats.overall.correct, 1);
  assert.equal(stats.overall.percent, 25, "Use answer-weighted accuracy, not average session percentages");
  assert.equal(stats.overall.points.length, 2);
  assert.equal(stats.domains[0].percent, 33);
  assert.equal(stats.domains[0].topics[0].total, 3);
  assert.equal(stats.domains[1].percent, 0);
  assert.equal(summarizeProgress(records, exam.id, "practice").overall.percent, 100);
});

test("domain and topic trends omit unrelated sessions and retain distinct same-time attempts", () => {
  const earlier = "2026-10-01T12:00:00.000Z", later = "2026-11-01T12:00:00.000Z";
  const records = [
    attempt("late-b", [outcome("q1", "1.1", true)], { finishedAt: later }),
    attempt("unrelated", [outcome("q3", "3.1", true, services)], { finishedAt: later }),
    attempt("early", [outcome("q1", "1.1", false), outcome("q2", "1.2", true)], { finishedAt: earlier }),
    attempt("late-a", [outcome("q1", "1.1", false)], { finishedAt: later }),
  ];
  const before = structuredClone(records);
  const stats = summarizeProgress(records, exam.id, "quiz");
  const domain = stats.domains[0];
  assert.deepEqual(domain.points.map(point => point.attemptId), ["early", "late-a", "late-b"]);
  assert.deepEqual(domain.points.map(point => point.percent), [50, 0, 100]);
  assert.deepEqual(domain.topics[0].points.map(point => point.percent), [0, 0, 100]);
  assert.equal(domain.topics[1].points.length, 1);
  assert.deepEqual(records, before, "Aggregation must not alter saved records");
});

test("older v1 attempts recover domains from source paths without rewriting local history", () => {
  const questionId = "N10-009/en/2.0-Network-Implementation/2.1-Routing/Example.json#0";
  const old = attempt("legacy", [{ questionId, objectiveId: "2.1", objectiveTitle: "Routing", correct: true }]);
  const storage = new MemoryStorage();
  const original = JSON.stringify({ version: 1, sessions: {}, attempts: [old] });
  storage.setItem(STORAGE_KEY, original);
  const store = createProgressStore(); store.initialize(storage);
  const stats = summarizeProgress(store.getSnapshot().data.attempts, exam.id, "quiz");
  assert.equal(store.getSnapshot().warning, null);
  assert.equal(stats.domains[0].code, "2.0");
  assert.equal(stats.domains[0].title, "Network Implementation");
  assert.equal(stats.domains[0].topics[0].title, "Routing");
  assert.equal(storage.getItem(STORAGE_KEY), original);
  store.saveAttempt(attempt("new", [outcome("new-q", "3.1", true, services)]));
  const restored = createProgressStore(); restored.initialize(storage);
  assert.deepEqual(restored.getSnapshot().data.attempts.find(item => item.id === "new")?.outcomes[0].domain, services);
  assert.equal(restored.getSnapshot().data.attempts.length, 2);
});

test("topics sort numerically, stay within their domain, and unknown domains are explicit", () => {
  const stats = summarizeProgress([attempt("groups", [
    outcome("q1", "1.10", true), outcome("q2", "1.2", true),
    outcome("q3", "1.2", false, services),
    { questionId: "unknown", objectiveId: "dns", objectiveTitle: "DNS", correct: false },
  ])], exam.id, "quiz");
  assert.deepEqual(stats.domains[0].topics.map(topic => topic.code), ["1.2", "1.10"]);
  assert.notEqual(stats.domains[0].topics[0].key, stats.domains[1].topics[0].key);
  assert.equal(stats.domains[2].title, "Uncategorized");
  assert.equal(stats.domains[2].topics[0].title, "DNS");
  assert.equal(stats.domains.reduce((total, domain) => total + domain.total, 0), stats.overall.total);
});

test("empty statistics have no fabricated zero scores or trend points", () => {
  for (const records of [[], [attempt("practice", [outcome("q1", "1.1", true)], { mode: "practice" })]]) {
    const stats = summarizeProgress(records, exam.id, "quiz");
    assert.equal(stats.overall.percent, null);
    assert.equal(stats.overall.total, 0);
    assert.deepEqual(stats.overall.points, []);
    assert.deepEqual(stats.domains, []);
  }
});
