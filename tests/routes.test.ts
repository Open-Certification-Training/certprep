import test from "node:test";
import assert from "node:assert/strict";
import { canonicalExamHref, findExamRoute, homeHref, practiceHref, progressHref, resultsHref } from "../src/lib/routes";

test("Network+ entry, practice and progress share the canonical exam path", () => {
  const id = "network-plus-n10-009";
  assert.equal(canonicalExamHref(id), "/network-plus/n10-009/");
  assert.equal(homeHref(), "/");
  assert.equal(practiceHref(id), "/network-plus/n10-009/practice/");
  assert.equal(progressHref(id), "/network-plus/n10-009/progress/");
  assert.equal(findExamRoute({ certification: "network-plus", examCode: "n10-009" })?.id, id);
});

test("unknown certifications and versions do not resolve to another exam", () => {
  assert.equal(findExamRoute({ certification: "network-plus", examCode: "n10-008" }), undefined);
  assert.equal(findExamRoute({ certification: "security-plus", examCode: "n10-009" }), undefined);
  assert.equal(canonicalExamHref("network-plus-n10-008"), undefined);
});

test("unregistered exam IDs cannot produce unsupported URLs", () => {
  const id = "new exam/&?code=1";
  assert.throws(() => practiceHref(id), /No public route/);
  assert.throws(() => progressHref(id), /No public route/);
  assert.equal(progressHref(), "/network-plus/n10-009/progress/");
});

test("results continue to address the original browser-local attempt ID", () => {
  assert.equal(resultsHref("saved/attempt?1"), "/results/?attempt=saved%2Fattempt%3F1");
});
