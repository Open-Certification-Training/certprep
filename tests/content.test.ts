import test from "node:test";
import assert from "node:assert/strict";
import { contentUrl, getCatalog, getExamBundle, getQuestionPack, ContentError } from "../src/lib/content/client";
import { catalogFixture, packFixture } from "./helpers";

test("resolves pack URLs against the actual distribution manifest location", async context => {
  context.mock.method(globalThis, "fetch", async () => Response.json(catalogFixture));
  const catalog = await getCatalog("https://content.example.org/releases/catalog.json");
  assert.equal(catalog.exams[0].packUrl, "https://content.example.org/releases/network-plus-preview-v1.json");
});

test("missing configuration and unsafe content protocols fail before fetching", async () => {
  await assert.rejects(getCatalog(""), (error: unknown) => error instanceof ContentError && error.kind === "configuration");
  assert.throws(() => contentUrl("javascript:alert(1)"), ContentError);
});

test("HTTP failures, unsupported schemas, and malformed packs are reported", async context => {
  const fetch = context.mock.method(globalThis, "fetch", async () => new Response("Unavailable", { status: 503 }));
  await assert.rejects(getQuestionPack("https://content.example.org/pack.json"), /503/);
  fetch.mock.mockImplementation(async () => Response.json({ schemaVersion: 2 }));
  await assert.rejects(getQuestionPack("https://content.example.org/pack.json"), (error: unknown) => error instanceof ContentError && error.kind === "version");
  fetch.mock.mockImplementation(async () => Response.json({ schemaVersion: 1, questions: [] }));
  await assert.rejects(getQuestionPack("https://content.example.org/pack.json"), (error: unknown) => error instanceof ContentError && error.kind === "format");
});

test("content is fetched without credentials and mismatched exam packs are rejected", async context => {
  const calls: RequestInit[] = [];
  context.mock.method(globalThis, "fetch", async (_url: string, options: RequestInit) => {
    calls.push(options);
    return Response.json(calls.length === 1 ? catalogFixture : { ...(packFixture as object), examId: "another-exam" });
  });
  await assert.rejects(getExamBundle("https://content.example.org/catalog.json", null, "preview-v1"), /different certification/);
  assert.ok(calls.every(call => call.credentials === "omit"));
});

test("an aborted content request is canceled instead of becoming a retryable failure", async context => {
  const controller = new AbortController(); controller.abort();
  context.mock.method(globalThis, "fetch", async (_url: string, options: RequestInit) => {
    assert.equal(options.signal?.aborted, true);
    throw new DOMException("Aborted", "AbortError");
  });
  await assert.rejects(getQuestionPack("https://content.example.org/pack.json", controller.signal), { name: "AbortError" });
});
