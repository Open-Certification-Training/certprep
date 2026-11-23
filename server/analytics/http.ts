import { randomUUID } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import { safeAnalytics, type Analytics } from "./store";
import type { AnalyticsEvent } from "./schema";

type RequestEvent = Extract<AnalyticsEvent, { kind: "request" }>;
export function trackRequest(req: IncomingMessage, res: ServerResponse, analytics: Analytics) {
  const requestId = randomUUID();
  res.setHeader("X-Request-ID", requestId);
  if (req.url === "/healthz") return;
  const started = performance.now();
  const sink = safeAnalytics(analytics);
  const route: RequestEvent["route"] = req.url === "/api/content/network-plus-n10-009" ? "content_current"
    : /^\/api\/content\/network-plus-n10-009\/[a-f0-9]{40}$/.test(req.url ?? "") ? "content_pinned"
    : req.url === "/api/generation/questions" ? "generation_questions"
    : req.url === "/api/generation/status" ? "generation_status"
    : req.url?.startsWith("/api/account/") ? "account" : "other";
  const method = ["GET", "POST", "PUT", "DELETE", "OPTIONS", "HEAD"].includes(req.method ?? "") ? req.method as RequestEvent["method"] : "other";
  let recorded = false;
  const finish = () => {
    if (recorded) return;
    recorded = true;
    sink.record({ kind: "request", requestId, route, method, status: res.writableFinished ? res.statusCode : 499,
      durationMs: performance.now() - started, outcome: res.writableFinished ? "completed" : "aborted" });
  };
  res.once("finish", finish); res.once("close", finish);
}
