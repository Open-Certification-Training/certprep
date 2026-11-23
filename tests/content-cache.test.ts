import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { CONTENT_STALE_MS, CONTENT_TTL_MS, createRepositoryCache } from "../server/content/cache";
import { createContentHandler } from "../server/content/http";
import { createGenerationHandler } from "../server/generation/http";
import { githubPackUrl } from "../src/lib/content/github";
import { pack } from "./helpers";

const first = "a".repeat(40), second = "b".repeat(40);
const source = (revision: string) => ({ ...pack, revision, sourceUrl: githubPackUrl(revision) });
const settle = () => new Promise(resolve => setTimeout(resolve, 0));

test("server content refreshes after one hour in the background, including unchanged revisions", async () => {
  let now = 0, headCalls = 0, packCalls = 0, head = first;
  const cache = createRepositoryCache({ now: () => now, resolveRevision: async () => { headCalls++; return head; }, loadPack: async revision => { packCalls++; return source(revision); } });
  await cache.getCurrent();
  now = CONTENT_TTL_MS - 1;
  await cache.getCurrent(); await cache.getPack(first);
  assert.deepEqual([headCalls, packCalls], [1, 1]);
  now++;
  assert.equal((await cache.getCurrent()).pack.revision, first, "Expired content is served while it refreshes");
  await settle();
  assert.deepEqual([headCalls, packCalls], [2, 2], "The underlying pack must not have a hidden permanent cache");
  head = second;
  assert.equal((await cache.getCurrent()).pack.revision, first, "A fresh head is reused until expiry");
  now += CONTENT_TTL_MS;
  assert.equal((await cache.getCurrent()).pack.revision, first, "The previous revision is served while the new one loads");
  await settle();
  assert.equal((await cache.getCurrent()).pack.revision, second);
  assert.deepEqual([headCalls, packCalls], [3, 4], "The expired pinned pack and the new revision's pack load before the revision is published");
  assert.equal((await cache.getPack(first)).revision, first, "Saved sessions retain their pinned revision after updates");
  await settle();
  assert.deepEqual([headCalls, packCalls], [3, 4]);
});

test("visitors never wait for a background refresh", async () => {
  let now = 0, packCalls = 0, release = () => {};
  const cache = createRepositoryCache({ now: () => now, resolveRevision: async () => first, loadPack: async revision => {
    if (++packCalls > 1) await new Promise<void>(resolve => { release = resolve; });
    return source(revision);
  } });
  await cache.getCurrent();
  now += CONTENT_TTL_MS;
  const responses = await Promise.all(Array.from({ length: 10 }, () => cache.getCurrent()));
  assert.ok(responses.every(response => response.pack.revision === first));
  await settle();
  assert.equal(packCalls, 2, "Concurrent stale reads share one refresh");
  release(); await settle();
  await cache.getCurrent();
  assert.equal(packCalls, 2, "The refreshed value is fresh again");
});

test("concurrent cold and expired requests share a single fetch", async () => {
  let now = 0, headCalls = 0, packCalls = 0;
  const cache = createRepositoryCache({ now: () => now, resolveRevision: async () => { headCalls++; return first; }, loadPack: async revision => { packCalls++; return source(revision); } });
  for (let batch = 0; batch < 2; batch++) {
    await Promise.all([...Array.from({ length: 20 }, () => cache.getCurrent()), ...Array.from({ length: 20 }, () => cache.getPack(first))]);
    assert.deepEqual([headCalls, packCalls], [batch + 1, batch + 1]);
    now += CONTENT_TTL_MS;
  }
});

test("failed loads are not cached, stale content is bounded, and the revision cache has bounded storage", async () => {
  let fail = true, calls = 0, now = 0;
  const cache = createRepositoryCache({ now: () => now, resolveRevision: async () => first, loadPack: async revision => { calls++; if (fail) throw new Error("Upstream unavailable"); return source(revision); } });
  await assert.rejects(cache.getCurrent(), /Upstream/);
  fail = false;
  await cache.getCurrent();
  assert.equal(calls, 2);
  await assert.rejects(cache.getPack("main"), /Invalid/);
  assert.equal(calls, 2);
  now += CONTENT_TTL_MS; fail = true;
  assert.equal((await cache.getCurrent()).pack.revision, first, "Expired content is served while GitHub is unavailable");
  await settle();
  assert.equal((await cache.getCurrent()).pack.revision, first);
  await settle();
  assert.equal(calls, 4, "Each request after a failed refresh retries in the background");
  now += CONTENT_STALE_MS;
  await assert.rejects(cache.getCurrent(), /Upstream/, "Content older than the stale window is not served");
  await settle();
  assert.equal(calls, 5);
  fail = false;
  await cache.getCurrent();
  assert.equal(calls, 6, "The failed load is retried on the next request");
  for (let n = 1; n <= 8; n++) await cache.getPack(n.toString(16).padStart(40, "0"));
  await cache.getPack(first);
  assert.equal(calls, 15, "Older revisions are evicted after eight cached packs");
});

test("HTTP content and generation share the repository cache and invalid paths never fetch GitHub", async context => {
  let loads = 0;
  const domain = { id: "1.0", title: "Example" };
  const loaded = { ...source(first), questions: [{ ...pack.questions[0], domain, objectiveId: "1.1" }] };
  const cache = createRepositoryCache({ resolveRevision: async () => first, loadPack: async () => { loads++; return loaded; } });
  const origin = "https://app.example";
  const content = createContentHandler(cache, [origin]);
  const generation = createGenerationHandler({ apiKey: "test-only", model: "gemma4:31b", origins: [origin], loadPack: cache.getPack, fetchImpl: async () => Response.json({ done: true, message: { content: JSON.stringify({ questions: [
    { objectiveId: "1.1", prompt: "Which service maps a host name to a network address?", options: ["DNS", "SSH", "NTP", "SMTP"], correctAnswerIndex: 0, difficulty: "easy" as const, explanation: "DNS resolves host names to the addresses used by network clients." },
    { objectiveId: "1.1", prompt: "Which protocol synchronizes device clocks across an IP network?", options: ["NTP", "SSH", "ARP", "HTTP"], correctAnswerIndex: 0, difficulty: "easy" as const, explanation: "NTP allows devices to synchronize their clocks with time servers." },
  ] }) } }) });
  const server = createServer((req, res) => req.url?.startsWith("/api/content/") ? content(req, res) : generation(req, res));
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  context.after(() => new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve())));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const url = `${base}/api/content/${pack.examId}`;
  const responses = await Promise.all(Array.from({ length: 5 }, () => fetch(url, { headers: { Origin: origin } })));
  for (const response of responses) {
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("Cache-Control"), "no-store");
    assert.equal(response.headers.get("Access-Control-Allow-Origin"), origin);
    assert.equal((await response.json()).pack.revision, first);
  }
  assert.equal((await fetch(`${url}/${first}`)).status, 200);
  assert.equal((await fetch(`${url}/main`)).status, 404);
  assert.equal((await fetch(`${url}?url=https://other.example`)).status, 404);
  assert.equal((await fetch(url, { method: "POST" })).status, 405);
  const generated = await fetch(`${base}/api/generation/questions`, { method: "POST", headers: { "Content-Type": "application/json", Origin: origin }, body: JSON.stringify({ examId: pack.examId, revision: first, domainId: domain.id }) });
  assert.equal(generated.status, 200);
  assert.equal((await generated.json()).questions.length, 2);
  assert.equal(loads, 1, "Page loads, saved-session loads, and generation share one repository fetch");
  // Content remains available without an Ollama key; this handler has no credential dependency.
});
