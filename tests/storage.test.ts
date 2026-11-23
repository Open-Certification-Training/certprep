import test from "node:test";
import assert from "node:assert/strict";
import { createProgressStore, STORAGE_KEY } from "../src/lib/storage/progress";
import { answerQuestion } from "../src/features/practice/engine";
import { MemoryStorage, session, pack, completed } from "./helpers";

test("restores answer order, answers, and position across a fresh store", () => {
  const storage = new MemoryStorage();
  const first = createProgressStore(); first.initialize(storage);
  const active = { ...answerQuestion(session(), pack, "preview-dns", ["dns"]), currentIndex: 1 };
  first.saveActiveSession(active);
  const second = createProgressStore(); second.initialize(storage);
  assert.deepEqual(second.getSnapshot().data.sessions[active.exam.id], active);
});

test("finishing is idempotent and removes only the matching active session", () => {
  const store = createProgressStore(); store.initialize(new MemoryStorage());
  store.saveActiveSession(session());
  store.saveAttempt(completed()); store.saveAttempt(completed());
  assert.equal(store.getSnapshot().data.attempts.length, 1);
  assert.equal(Object.keys(store.getSnapshot().data.sessions).length, 0);
  store.saveActiveSession(session("quiz", "new-session"));
  store.saveAttempt(completed());
  assert.equal(Object.values(store.getSnapshot().data.sessions)[0].id, "new-session");
});

test("corrupt or newer local data is preserved instead of overwritten", () => {
  for (const raw of ["{bad", '{"version":2,"important":"future data"}']) {
    const storage = new MemoryStorage(); storage.setItem(STORAGE_KEY, raw);
    const store = createProgressStore(); store.initialize(storage);
    store.saveActiveSession(session());
    assert.equal(storage.getItem(STORAGE_KEY), raw);
    assert.ok(store.getSnapshot().warning);
    assert.equal(Object.keys(store.getSnapshot().data.sessions).length, 1);
  }
});

test("unavailable storage and quota errors keep new progress usable in memory", () => {
  const store = createProgressStore(); store.initialize(null); store.saveAttempt(completed());
  assert.equal(store.getSnapshot().data.attempts.length, 1);
  assert.ok(store.getSnapshot().warning);
  const quota = createProgressStore(); quota.initialize({ getItem: () => null, setItem: () => { throw new Error("Quota exceeded"); } });
  quota.saveAttempt(completed()); quota.saveAttempt(completed("second"));
  assert.equal(quota.getSnapshot().data.attempts.length, 2);
  assert.ok(quota.getSnapshot().warning);
});

test("writes retain completed attempts added by another tab", () => {
  const storage = new MemoryStorage();
  const first = createProgressStore(); first.initialize(storage);
  const second = createProgressStore(); second.initialize(storage);
  first.saveAttempt(completed("first")); second.saveAttempt(completed("second"));
  first.refresh();
  assert.equal(first.getSnapshot().data.attempts.length, 2);
});
