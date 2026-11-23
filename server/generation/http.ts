import { createHash, randomUUID } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import type { LoadedPack } from "../../src/lib/content/types";
import { createRepositoryCache } from "../content/cache";
import { GenerationRequestSchema, type GeneratedPack } from "../../src/lib/generation/schema";
import { generateQuestions, GenerationError } from "./service";

import { generatedBatchId, safeAnalytics, type Analytics } from "../analytics/store";
import type { AnalyticsEvent } from "../analytics/schema";

export type ServerOptions = { apiKey: string; model: string; origins: string[]; maxPerHour?: number; maxConcurrent?: number; fetchImpl?: typeof fetch; loadPack?: (revision: string) => Promise<LoadedPack>; now?: () => number; analytics?: Analytics };

export function createGenerationHandler(options: ServerOptions) {
  const now = options.now ?? Date.now;
  const analytics = safeAnalytics(options.analytics);
  const loadPack = options.loadPack ?? createRepositoryCache({ now, analytics }).getPack;
  const cache = new Map<string, { expires: number; result: GeneratedPack }>();
  let hour = now(), requests = 0, active = 0;

  return async (req: IncomingMessage, res: ServerResponse) => {
    const started = performance.now();
    const requestId = String(res.getHeader("X-Request-ID") ?? randomUUID());
    res.setHeader("X-Request-ID", requestId);
    let context: { examId: "network-plus-n10-009"; revision: string; domainId: string } | undefined;
    const record = (data: Pick<Extract<AnalyticsEvent, { kind: "generation" }>, "outcome" | "status" | "batchId" | "questionCount" | "topicCount">) => {
      if (context) analytics.record({ kind: "generation", requestId, ...context, model: options.model, durationMs: performance.now() - started, ...data });
    };
    const send = (status: number, data: unknown) => { if (!res.destroyed) { res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" }); res.end(JSON.stringify(data)); } };
    const origin = req.headers.origin;
    if (origin && options.origins.includes(origin)) {
      res.setHeader("Access-Control-Allow-Origin", origin);
      res.setHeader("Vary", "Origin");
    }
    if (req.url === "/healthz" && req.method === "GET") { send(200, { ok: true }); return; }
    if (req.url === "/api/generation/status" && req.method === "GET") { send(200, { available: Boolean(options.apiKey) }); return; }
    if (req.url !== "/api/generation/questions") { send(404, { error: "Not found." }); return; }
    if (!origin || !options.origins.includes(origin)) { send(403, { error: "This origin is not allowed." }); return; }
    if (req.method === "OPTIONS") {
      res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS"); res.setHeader("Access-Control-Allow-Headers", "Content-Type"); send(204, null); return;
    }
    if (req.method !== "POST") { send(405, { error: "Use POST for question generation." }); return; }
    if (!options.apiKey) { send(503, { error: "Question generation is not configured yet." }); return; }
    if (req.headers["content-type"]?.split(";")[0] !== "application/json") { send(415, { error: "Send a JSON request." }); return; }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(new DOMException("Generation deadline", "TimeoutError")), 180_000);
    res.once("close", () => { if (!res.writableEnded) controller.abort(); });
    let counted = false;
    try {
      let size = 0;
      const chunks: Buffer[] = [];
      for await (const chunk of req) {
        size += chunk.length;
        if (size > 1_100_000) throw new GenerationError(413, "The generation request is too large.");
        chunks.push(Buffer.from(chunk));
      }
      const parsed = GenerationRequestSchema.safeParse(JSON.parse(Buffer.concat(chunks).toString("utf8")));
      if (!parsed.success) throw new GenerationError(400, "Choose a valid certification, content revision, and domain.");
      const request = parsed.data;
      context = { examId: request.examId, revision: request.revision, domainId: request.domainId };
      const key = createHash("sha256").update(JSON.stringify({ ...request, avoidPrompts: request.avoidPrompts.toSorted() })).digest("hex");
      const cached = cache.get(key);
      if (cached && cached.expires > now()) { record({ outcome: "cache_hit", status: 200, batchId: generatedBatchId(cached.result) }); send(200, cached.result); return; }
      if (now() - hour >= 3_600_000) { hour = now(); requests = 0; }
      if (requests >= (options.maxPerHour ?? 30) || active >= (options.maxConcurrent ?? 2)) {
        res.setHeader("Retry-After", "60"); throw new GenerationError(429, "Generation is busy. Try again later.");
      }
      active++; requests++; counted = true;
      record({ outcome: "started" });
      const pack = await loadPack(request.revision);
      controller.signal.throwIfAborted();
      const result = await generateQuestions(request, pack, { apiKey: options.apiKey, model: options.model, fetchImpl: options.fetchImpl, signal: controller.signal, analytics, requestId });
      if (cache.size >= 50) cache.delete(cache.keys().next().value!);
      cache.set(key, { expires: now() + 3_600_000, result });
      analytics.batch(requestId, result);
      record({ outcome: "succeeded", status: 200, batchId: generatedBatchId(result), questionCount: result.questions.length, topicCount: new Set(result.questions.map(question => question.objectiveId)).size });
      send(200, result);
    } catch (error) {
      record({ outcome: "failed", status: res.destroyed ? 499 : error instanceof GenerationError ? error.status : error instanceof SyntaxError ? 400 : 503 });
      if (error instanceof GenerationError) send(error.status, { error: error.message });
      else if (error instanceof SyntaxError) send(400, { error: "Send a valid JSON request." });
      else send(503, { error: "Question generation is unavailable. Your saved progress is unchanged." });
    } finally { clearTimeout(timer); if (counted) active--; }
  };
}
