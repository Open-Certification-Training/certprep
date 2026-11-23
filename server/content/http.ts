import type { IncomingMessage, ServerResponse } from "node:http";
import type { RepositoryCache } from "./cache";

export function createContentHandler(cache: RepositoryCache, origins: string[]) {
  return async (req: IncomingMessage, res: ServerResponse) => {
    const send = (status: number, value?: unknown) => {
      if (res.destroyed) return;
      // The server owns the TTL; a browser cache must not add another stale hour.
      res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" });
      res.end(value === undefined ? undefined : JSON.stringify(value));
    };
    const origin = req.headers.origin;
    if (origin && origins.includes(origin)) res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
    const match = req.url?.match(/^\/api\/content\/network-plus-n10-009(?:\/([a-f0-9]{40}))?\/?$/);
    if (!match) { send(404, { error: "Content not found." }); return; }
    if (req.method === "OPTIONS") { res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS"); send(204); return; }
    if (req.method !== "GET") { res.setHeader("Allow", "GET, OPTIONS"); send(405, { error: "Use GET for content." }); return; }
    try { send(200, match[1] ? await cache.getPack(match[1]) : await cache.getCurrent()); }
    catch { send(503, { error: "Content is temporarily unavailable. Try again shortly." }); }
  };
}
