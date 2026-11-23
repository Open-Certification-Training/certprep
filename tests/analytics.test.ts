import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { analyticsConfig, createAnalytics, generatedBatchId, type Analytics } from "../server/analytics/store";
import { readAnalytics } from "../server/analytics/report";
import { trackRequest } from "../server/analytics/http";
import type { AnalyticsEvent } from "../server/analytics/schema";
import { createRepositoryCache } from "../server/content/cache";
import { createGenerationHandler } from "../server/generation/http";
import { GENERATION_PROMPT_VERSION, generateQuestions, modelMetrics, validateDraft } from "../server/generation/service";
import { pack } from "./helpers";

const domain = { id: "1.0", title: "Example" };
const source = { ...pack, revision: "a".repeat(40), questions: [{ ...pack.questions[0], domain, objectiveId: "1.1" }] };
const request = { examId: "network-plus-n10-009" as const, revision: source.revision, domainId: domain.id, avoidPrompts: [] };
const draft = { questions: [
  { objectiveId: "1.1", prompt: "Which service maps a host name to a network address?", options: ["DNS", "SSH", "NTP", "SMTP"], correctAnswerIndex: 0, difficulty: "easy" as const, explanation: "DNS resolves host names to the addresses used by network clients." },
  { objectiveId: "1.1", prompt: "Which protocol synchronizes device clocks across an IP network?", options: ["NTP", "SSH", "ARP", "HTTP"], correctAnswerIndex: 0, difficulty: "easy" as const, explanation: "NTP allows devices to synchronize their clocks with time servers." },
] };
const requestEvent = (): AnalyticsEvent => ({ kind: "request", requestId: randomUUID(), route: "generation_questions", method: "POST", status: 200, durationMs: 12, outcome: "completed" });
function tempDb(context: { after: (fn: () => void) => void }) {
  const dir = mkdtempSync(join(tmpdir(), "certprep-analytics-"));
  context.after(() => rmSync(dir, { recursive: true, force: true }));
  return join(dir, "analytics.sqlite");
}
function allEvents(path: string) {
  const db = new DatabaseSync(path, { readOnly: true });
  try { return db.prepare("SELECT data FROM events ORDER BY id").all().map(row => JSON.parse(String(row.data)) as AnalyticsEvent); }
  finally { db.close(); }
}

test("diagnostics preserve old history across restarts, omit unknown fields, and redact secrets", context => {
  const path = tempDb(context);
  let now = Date.now();
  let store = createAnalytics({ path, now: () => now, secrets: ["test-only-secret"] });
  const event = requestEvent();
  store.record(Object.assign(event, { headers: { authorization: "private" }, rawUrl: "/?token=private", answers: ["private"] }));
  const batch = validateDraft(JSON.stringify(draft), request, source, "gemma4:31b");
  batch.questions[0].explanation += " test-only-secret";
  store.batch(event.kind === "request" ? event.requestId : randomUUID(), batch);
  store.batch(randomUUID(), batch);
  assert.equal(store.status().dropped, 0);
  store.close();
  assert.equal(statSync(path).mode & 0o777, 0o600);
  const saved = JSON.stringify(readAnalytics(path, { batchId: generatedBatchId(batch) }));
  assert.ok(saved.includes("[REDACTED]")); assert.ok(!saved.includes("test-only-secret"));
  assert.ok(!JSON.stringify(allEvents(path)).includes("private"));
  now += 3 * 365 * 86_400_000;
  // An obsolete local/deployment setting cannot re-enable expiry.
  assert.deepEqual(analyticsConfig({ NODE_ENV: "test", ANALYTICS_DB_PATH: path, ANALYTICS_RETENTION_DAYS: "14" }), { path });
  store = createAnalytics({ path, now: () => now });
  context.after(() => store.close());
  for (let n = 0; n < 5; n++) store.record(requestEvent());
  assert.equal(allEvents(path).length, 6);
  const nextBatch = validateDraft(JSON.stringify(draft), request, source, "gemma4:31b");
  store.batch(randomUUID(), nextBatch);
  assert.ok(readAnalytics(path, { batchId: generatedBatchId(batch) }));
  assert.ok(readAnalytics(path, { batchId: generatedBatchId(nextBatch) }));
  const report = JSON.parse(JSON.stringify(readAnalytics(path, { now, hours: 3 * 365 * 24 + 1 })));
  assert.equal(report.requests.count, 6);
  assert.equal(report.questions.batches, 2, "Inspection can include history older than the former 90-day reporting limit");
});

test("diagnostics keep records beyond the former event and batch caps on writes and restart", context => {
  const path = tempDb(context), now = Date.now();
  let store = createAnalytics({ path, now: () => now });
  context.after(() => store.close());
  store.close();
  // Seed a populated existing database efficiently, then exercise real writes/reopening.
  const db = new DatabaseSync(path);
  const event = requestEvent();
  db.prepare(`WITH RECURSIVE sequence(n) AS (VALUES(1) UNION ALL SELECT n+1 FROM sequence WHERE n < 100000)
    INSERT INTO events(at,kind,request_id,data) SELECT ?,?,?,? FROM sequence`)
    .run(now, event.kind, "requestId" in event ? event.requestId : null, JSON.stringify(event));
  db.close();
  store = createAnalytics({ path, now: () => now });
  store.record(requestEvent());
  const firstBatch = validateDraft(JSON.stringify(draft), request, source, "gemma4:31b");
  store.batch(randomUUID(), firstBatch);
  for (let n = 0; n < 500; n++) store.batch(randomUUID(), validateDraft(JSON.stringify(draft), request, source, "gemma4:31b"));
  assert.equal(store.status().dropped, 0);
  store.close();
  store = createAnalytics({ path, now: () => now + 365 * 86_400_000 });
  store.record(requestEvent());
  const reader = new DatabaseSync(path, { readOnly: true });
  try {
    assert.equal(reader.prepare("SELECT count(*) AS n FROM events").get()!.n, 100002);
    assert.equal(reader.prepare("SELECT count(*) AS n FROM batches").get()!.n, 501);
  } finally { reader.close(); }
  assert.ok(readAnalytics(path, { batchId: generatedBatchId(firstBatch) }));
});

test("HTTP diagnostics correlate repaired generation, cached batches, quota errors and safe request metadata", async context => {
  const path = tempDb(context), analytics = createAnalytics({ path });
  context.after(() => analytics.close());
  let calls = 0;
  const cache = createRepositoryCache({ analytics, loadPack: async () => source });
  const handler = createGenerationHandler({ analytics, apiKey: "test-secret", model: "gemma4:31b", origins: ["https://app.example"], maxPerHour: 1, loadPack: cache.getPack,
    fetchImpl: async () => Response.json({ done: true, total_duration: 20_000_000, prompt_eval_count: 100, eval_count: 50,
      message: { content: ++calls === 1 ? "bad JSON including test-secret" : JSON.stringify(draft) } }) });
  const server = createServer((req, res) => { trackRequest(req, res, analytics); return handler(req, res); });
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  context.after(() => new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve())));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const post = (body: unknown) => fetch(`${base}/api/generation/questions`, { method: "POST", headers: { Origin: "https://app.example", "Content-Type": "application/json", "X-Request-ID": "untrusted-client-id" }, body: JSON.stringify(body) });
  const first = await post(request), batch = await first.json();
  assert.equal(first.status, 200);
  const requestId = first.headers.get("X-Request-ID")!;
  assert.notEqual(requestId, "untrusted-client-id");
  assert.equal((await post(request)).status, 200);
  assert.equal(calls, 2);
  assert.equal((await post({ ...request, avoidPrompts: ["Previously generated text"] })).status, 429);
  assert.equal((await fetch(`${base}/?secret=never-store-this`)).status, 404);
  assert.equal((await fetch(`${base}/api/generation/analytics`)).status, 404);
  await fetch(`${base}/healthz`);
  await cache.getPack(source.revision);
  const events = allEvents(path), text = JSON.stringify(events);
  assert.ok(!text.includes("test-secret") && !text.includes("never-store-this") && !text.includes("untrusted-client-id"));
  const modelCalls = events.filter(event => event.kind === "model_call");
  assert.deepEqual(modelCalls.map(call => [call.attempt, call.outcome, call.reason]), [[1, "invalid_output", "invalid_json"], [2, "accepted", undefined]]);
  assert.ok(modelCalls.every(call => call.requestId === requestId && call.metrics?.totalMs === 20));
  assert.ok(modelCalls.every(call => call.promptVersion === GENERATION_PROMPT_VERSION));
  const saved = readAnalytics(path, { batchId: generatedBatchId(batch) });
  assert.ok(saved);
  const savedPack = JSON.parse(JSON.stringify(saved)).pack;
  assert.ok(savedPack.questions.every((question: { difficulty?: string }) => question.difficulty === "easy"));
  const trace = JSON.parse(JSON.stringify(readAnalytics(path, { requestId })));
  assert.equal(trace.length, 5, "Started, invalid call, accepted call, success, completed HTTP request");
  const report = JSON.parse(JSON.stringify(readAnalytics(path)));
  assert.equal(report.questions.batches, 1, "A cached response does not create another batch");
  assert.equal(report.questions.total, 2);
  assert.equal(report.generation.outcomes.cache_hit, 1);
  assert.equal(report.modelCalls.output.tokens, 100, "Includes tokens spent on the invalid attempt");
  assert.equal(report.contentCache["pack:hit"], 1);
  assert.equal(report.requests.count, 5, "Health probes are excluded");
  assert.equal(report.requests.statusCounts[429], 1);
});

test("upstream failures, missing metrics and unavailable diagnostics do not leak or disrupt generation", async context => {
  assert.deepEqual(modelMetrics({ prompt_eval_count: -1, eval_count: "4", total_duration: Infinity }), {});
  assert.deepEqual(modelMetrics({ prompt_eval_count: 0, eval_count: 8, eval_duration: 1_500_000 }), { inputTokens: 0, outputTokens: 8, evalMs: 1.5 });
  const events: AnalyticsEvent[] = [];
  const analytics: Analytics = { record: event => events.push(event), batch() {} };
  await assert.rejects(generateQuestions(request, source, { apiKey: "private", model: "gemma4:31b", analytics,
    fetchImpl: async () => Response.json({ error: "private" }, { status: 401 }) }));
  assert.equal(events[0].kind, "model_call");
  assert.ok(JSON.stringify(events).includes("upstream_error"));
  assert.ok(!JSON.stringify(events).includes("private"));
  await assert.rejects(generateQuestions(request, source, { apiKey: "private", model: "gemma4:31b", analytics,
    fetchImpl: async () => new Response("x".repeat(250_001)) }));
  assert.ok(JSON.stringify(events).includes("response_error"));
  let warnings = 0;
  // A directory cannot be opened as a SQLite database; warnings are throttled.
  const unavailable = createAnalytics({ path: tmpdir(), warn: () => warnings++ });
  context.after(() => unavailable.close());
  unavailable.record(requestEvent()); unavailable.record(requestEvent());
  assert.equal(unavailable.status().available, false);
  assert.equal(warnings, 1);
  const throwing: Analytics = { record() { throw new Error("disk failure"); }, batch() { throw new Error("disk failure"); } };
  const cache = createRepositoryCache({ analytics: throwing, loadPack: async () => source });
  assert.equal((await cache.getPack(source.revision)).revision, source.revision);
  const result = await generateQuestions(request, source, { apiKey: "private", model: "gemma4:31b", analytics: throwing,
    fetchImpl: async () => Response.json({ done: true, message: { content: JSON.stringify(draft) } }) });
  assert.equal(result.questions.length, 2);
});
