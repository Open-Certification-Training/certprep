import { getGithubQuestionPack, githubExam, githubPackUrl, resolveGithubRevision } from "../../src/lib/content/github";
import type { ExamBundle, LoadedPack } from "../../src/lib/content/types";

import { safeAnalytics, type Analytics } from "../analytics/store";

export const CONTENT_TTL_MS = 60 * 60 * 1000;
/** How long past its TTL an entry may still be served while a background refresh runs or keeps failing. */
export const CONTENT_STALE_MS = 24 * 60 * 60 * 1000;
export type RepositoryCache = { getCurrent: () => Promise<ExamBundle>; getPack: (revision: string) => Promise<LoadedPack> };

export function createRepositoryCache(options: {
  now?: () => number;
  analytics?: Analytics;
  resolveRevision?: (signal: AbortSignal) => Promise<string>;
  loadPack?: (revision: string, signal: AbortSignal) => Promise<LoadedPack>;
} = {}): RepositoryCache {
  const now = options.now ?? Date.now;
  const analytics = safeAnalytics(options.analytics);
  function cached<T>(cache: "revision" | "pack", limit: number, load: (key: string, signal: AbortSignal) => Promise<T>) {
    const values = new Map<string, { value: T; expires: number }>();
    const pending = new Map<string, Promise<T>>();
    type Outcome = "hit" | "stale" | "miss" | "shared" | "loaded" | "failed" | "busy" | "evicted";
    const record = (key: string, outcome: Outcome, durationMs?: number) => analytics.record({ kind: "content_cache", cache, outcome, durationMs, ...(cache === "pack" ? { revision: key } : {}) });
    const usable = (expires: number) => expires + CONTENT_STALE_MS > now();
    function refresh(key: string): Promise<T> | undefined {
      const existing = pending.get(key);
      if (existing) return existing;
      if (pending.size >= 4) return;
      const started = performance.now();
      // A disconnected visitor must not cancel a fetch shared with other requests.
      const task = Promise.resolve().then(() => load(key, AbortSignal.timeout(60_000))).then(value => {
        values.delete(key);
        for (const [id, old] of values) if (!usable(old.expires)) values.delete(id);
        if (values.size >= limit) {
          const oldest = values.keys().next().value!;
          values.delete(oldest); record(oldest, "evicted");
        }
        values.set(key, { value, expires: now() + CONTENT_TTL_MS });
        record(key, "loaded", performance.now() - started);
        return value;
      }).catch(error => { record(key, "failed", performance.now() - started); throw error; }).finally(() => pending.delete(key));
      pending.set(key, task);
      return task;
    }
    return async (key: string): Promise<T> => {
      const entry = values.get(key);
      if (entry && usable(entry.expires)) {
        values.delete(key); values.set(key, entry);
        if (entry.expires > now()) { record(key, "hit"); return entry.value; }
        // Serve the expired value at once; one background refresh replaces it, and failures retry on later requests.
        record(key, "stale");
        refresh(key)?.catch(() => {});
        return entry.value;
      }
      values.delete(key);
      if (pending.has(key)) { record(key, "shared"); return pending.get(key)!; }
      const task = refresh(key);
      if (!task) { record(key, "busy"); throw new Error("Content loading is busy. Try again shortly."); }
      record(key, "miss");
      return task;
    };
  }
  const pack = cached("pack", 8, (revision, signal) => options.loadPack
    ? options.loadPack(revision, signal)
    : getGithubQuestionPack(githubPackUrl(revision), signal));
  const getPack = (revision: string) => {
    if (!/^[a-f0-9]{40}$/.test(revision)) return Promise.reject(new Error("Invalid content revision."));
    return pack(revision);
  };
  // Warm the new revision's pack before publishing it, so a content update never makes a visitor wait.
  const revision = cached("revision", 1, async (_key, signal) => {
    const current = await (options.resolveRevision ?? resolveGithubRevision)(signal);
    await getPack(current);
    return current;
  });
  return {
    getPack,
    async getCurrent() {
      const current = await revision("main");
      return { exam: { ...githubExam, packUrl: githubPackUrl(current) }, pack: await getPack(current) };
    },
  };
}
