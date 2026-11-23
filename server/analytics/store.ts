import { mkdirSync, chmodSync } from "node:fs";
import { dirname } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { z } from "zod";
import { GeneratedPackSchema, type GeneratedPack } from "../../src/lib/generation/schema";
import { AnalyticsEventSchema, type AnalyticsEvent } from "./schema";

export type Analytics = {
  record: (event: AnalyticsEvent) => void;
  batch: (requestId: string, pack: GeneratedPack) => void;
};
export const noopAnalytics: Analytics = { record() {}, batch() {} };
// Instrumentation is best effort, including injected sinks used by integrations.
export function safeAnalytics(sink: Analytics = noopAnalytics): Analytics {
  return {
    record(event) { try { sink.record(event); } catch { /* Never fail a learner request. */ } },
    batch(requestId, pack) { try { sink.batch(requestId, pack); } catch { /* See above. */ } },
  };
}
export function generatedBatchId(pack: GeneratedPack) {
  return z.uuid().parse(pack.questions[0]?.id.split(":")[1]);
}

export function analyticsConfig(env: NodeJS.ProcessEnv = process.env) {
  return { path: env.ANALYTICS_DB_PATH ?? ".data/analytics.sqlite" };
}

export function createAnalytics(options: { path: string; now?: () => number; secrets?: string[]; warn?: () => void }) {
  const now = options.now ?? Date.now;
  let db: DatabaseSync | undefined;
  let lastWarning = -Infinity, dropped = 0, closed = false;
  const warn = () => {
    dropped++;
    if (now() - lastWarning >= 60_000) {
      lastWarning = now();
      (options.warn ?? (() => console.warn("Diagnostics storage unavailable; analytics records may be dropped.")))();
    }
  };
  const guard = (work: () => void) => { try { work(); } catch { warn(); } };
  try {
    if (options.path !== ":memory:") mkdirSync(dirname(options.path), { recursive: true, mode: 0o700 });
    db = new DatabaseSync(options.path, { timeout: 50 });
    if (options.path !== ":memory:") chmodSync(options.path, 0o600);
    db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA synchronous = NORMAL;
      PRAGMA journal_size_limit = 4194304;
      PRAGMA wal_autocheckpoint = 100;
      CREATE TABLE IF NOT EXISTS events (id INTEGER PRIMARY KEY, at INTEGER NOT NULL, kind TEXT NOT NULL, request_id TEXT, data TEXT NOT NULL) STRICT;
      CREATE INDEX IF NOT EXISTS events_at ON events(at);
      CREATE INDEX IF NOT EXISTS events_request ON events(request_id);
      CREATE TABLE IF NOT EXISTS batches (id TEXT PRIMARY KEY, at INTEGER NOT NULL, request_id TEXT NOT NULL, data TEXT NOT NULL) STRICT;
      CREATE INDEX IF NOT EXISTS batches_at ON batches(at);
      PRAGMA user_version = 1;
    `);
  } catch {
    try { db?.close(); } catch { /* Opening failed. */ }
    db = undefined; warn();
  }
  const connection = db;
  const redact = (data: unknown) => JSON.stringify(data, (_key, value) => typeof value === "string"
    ? (options.secrets ?? []).filter(Boolean).reduce((text, secret) => text.replaceAll(secret, "[REDACTED]"), value) : value);
  // History is append-only: no age-based cleanup or capacity-based eviction.
  return {
    record(event: AnalyticsEvent) {
      guard(() => {
        if (!connection || closed) { warn(); return; }
        // Runtime allowlist: headers, URLs, prompts, answers and arbitrary error text cannot enter events.
        const clean = AnalyticsEventSchema.parse(event);
        connection.prepare("INSERT INTO events(at,kind,request_id,data) VALUES(?,?,?,?)")
          .run(now(), clean.kind, "requestId" in clean ? clean.requestId : null, redact(clean));
      });
    },
    batch(requestId: string, pack: GeneratedPack) {
      guard(() => {
        if (!connection || closed) { warn(); return; }
        z.uuid().parse(requestId);
        const clean = GeneratedPackSchema.parse(pack), id = generatedBatchId(clean);
        const data = redact(clean);
        if (Buffer.byteLength(data) > 250_000) throw new Error("Batch too large for diagnostics.");
        if (connection.prepare("SELECT id FROM batches WHERE id = ?").get(id)) return;
        connection.prepare("INSERT INTO batches(id,at,request_id,data) VALUES(?,?,?,?)").run(id, now(), requestId, data);
      });
    },
    status: () => ({ available: Boolean(connection) && !closed, dropped }),
    close() { if (!closed) { closed = true; guard(() => connection?.close()); } },
  };
}
