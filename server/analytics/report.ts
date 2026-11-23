import { DatabaseSync } from "node:sqlite";
import type { AnalyticsEvent } from "./schema";

export function readAnalytics(path: string, options: { hours?: number; batchId?: string; requestId?: string; now?: number } = {}) {
  const db = new DatabaseSync(path, { readOnly: true, timeout: 1_000 });
  try {
    if (options.batchId) {
      const row = db.prepare("SELECT id,at,request_id,data FROM batches WHERE id = ?").get(options.batchId);
      return row ? { id: row.id, storedAt: new Date(Number(row.at)).toISOString(), requestId: row.request_id, pack: JSON.parse(String(row.data)) } : null;
    }
    if (options.requestId) {
      return db.prepare("SELECT at,data FROM events WHERE request_id = ? ORDER BY id").all(options.requestId)
        .map(row => ({ at: new Date(Number(row.at)).toISOString(), ...JSON.parse(String(row.data)) }));
    }
    const hours = options.hours ?? 24;
    if (!Number.isFinite(hours) || hours <= 0) throw new Error("Hours must be a finite number greater than zero.");
    const now = options.now ?? Date.now(), since = now - hours * 3_600_000;
    if (Number.isNaN(new Date(since).getTime())) throw new Error("The requested time range is outside supported dates.");
    const rows = db.prepare("SELECT at,data FROM events WHERE at >= ? AND at <= ? ORDER BY id").all(since, now);
    const events = rows.map(row => JSON.parse(String(row.data)) as AnalyticsEvent);
    const requests = events.filter(event => event.kind === "request");
    const calls = events.filter(event => event.kind === "model_call");
    const jobs = events.filter(event => event.kind === "generation");
    // Aggregate inside SQLite so a summary never loads hundreds of full question batches into Node's heap.
    const batches = db.prepare(`SELECT id,at,request_id,json_extract(data,'$.domain') AS domain,
      json_extract(data,'$.questions[0].generation.model') AS model,json_array_length(data,'$.questions') AS question_count
      FROM batches WHERE at >= ? AND at <= ? ORDER BY at DESC, rowid DESC`).all(since, now)
      .map(row => ({ id: String(row.id), storedAt: new Date(Number(row.at)).toISOString(), requestId: String(row.request_id),
        domain: JSON.parse(String(row.domain)), model: String(row.model), questionCount: Number(row.question_count) }));
    const topics = db.prepare(`SELECT json_extract(q.value,'$.domain.id') || '/' || json_extract(q.value,'$.objectiveId') AS topic, count(*) AS n
      FROM batches b, json_each(b.data,'$.questions') q WHERE b.at >= ? AND b.at <= ? GROUP BY topic`).all(since, now);
    const countBy = <T>(values: T[], key: (value: T) => string) => {
      const counts: Record<string, number> = {};
      for (const value of values) { const name = key(value); counts[name] = (counts[name] ?? 0) + 1; }
      return counts;
    };
    const timings = (values: number[]) => {
      const sorted = values.toSorted((a, b) => a - b);
      const round = (n: number) => Math.round(n * 100) / 100;
      return { count: values.length, averageMs: values.length ? round(values.reduce((a, b) => a + b, 0) / values.length) : null,
        p50Ms: values.length ? round(sorted[Math.ceil(values.length * .5) - 1]) : null,
        p95Ms: values.length ? round(sorted[Math.ceil(values.length * .95) - 1]) : null };
    };
    const sumTokens = (key: "inputTokens" | "cachedInputTokens" | "outputTokens") => {
      const values = calls.flatMap(call => call.metrics?.[key] === undefined ? [] : [call.metrics[key]!]);
      return { reportedCalls: values.length, tokens: values.length ? values.reduce((a, b) => a + b, 0) : null };
    };
    return {
      since: new Date(since).toISOString(), until: new Date(now).toISOString(),
      note: "Server diagnostics in the requested time range. History is retained indefinitely; the report window does not delete data. No learner performance data.",
      requests: { ...timings(requests.map(event => event.durationMs)), statusCounts: countBy(requests, event => String(event.status)),
        routes: [...new Set(requests.map(event => event.route))].map(route => ({ route, ...timings(requests.filter(event => event.route === route).map(event => event.durationMs)) })) },
      contentCache: countBy(events.filter(event => event.kind === "content_cache"), event => `${event.cache}:${event.outcome}`),
      contentLoad: timings(events.flatMap(event => event.kind === "content_cache" && event.outcome === "loaded" && event.durationMs !== undefined ? [event.durationMs] : [])),
      generation: { outcomes: countBy(jobs, event => event.outcome), duration: timings(jobs.filter(event => event.outcome !== "started").map(event => event.durationMs)),
        domains: countBy(jobs.filter(event => event.outcome === "succeeded"), event => event.domainId) },
      modelCalls: { ...timings(calls.map(event => event.durationMs)), outcomes: countBy(calls, event => event.outcome),
        validationFailures: countBy(calls.filter(event => event.reason), event => event.reason!),
        input: sumTokens("inputTokens"), cachedInput: sumTokens("cachedInputTokens"), output: sumTokens("outputTokens") },
      questions: { batches: batches.length, total: batches.reduce((count, batch) => count + batch.questionCount, 0),
        topics: Object.fromEntries(topics.map(row => [String(row.topic), Number(row.n)])) },
      recentBatches: batches.slice(0, 20),
    };
  } finally { db.close(); }
}
