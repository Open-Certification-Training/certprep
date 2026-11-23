import test from "node:test";
import assert from "node:assert/strict";
import { mergeProgress } from "../src/lib/storage/sync";
import { createProfileStore, newerProfile, PROFILE_STORAGE_KEY, type Profile } from "../src/lib/storage/profile";
import type { SavedProgress } from "../src/lib/storage/progress";
import { completed, MemoryStorage, session } from "./helpers";

const empty = (): SavedProgress => ({ version: 1, sessions: {}, attempts: [], answered: [] });

test("merging progress from two devices keeps every attempt and answered question", () => {
  const laptop = { ...empty(), attempts: [completed("laptop")], answered: [{ examId: "e", revision: "r", questionId: "q1" }] };
  const phone = { ...empty(), attempts: [completed("phone"), completed("laptop")], answered: [{ examId: "e", revision: "r", questionId: "q1" }, { examId: "e", revision: "r", questionId: "q2" }] };
  const merged = mergeProgress(laptop, phone);
  assert.deepEqual(merged.attempts.map(attempt => attempt.id).sort(), ["laptop", "phone"]);
  assert.equal(merged.answered.length, 2);
  assert.deepEqual(mergeProgress(phone, laptop).attempts.map(a => a.id).sort(), ["laptop", "phone"]);
});

test("the newest unfinished session wins, and finished sessions are dropped", () => {
  const older = { ...session("quiz", "older"), updatedAt: "2026-11-01T12:00:00.000Z" };
  const newer = { ...session("practice", "newer"), updatedAt: "2026-11-02T12:00:00.000Z" };
  const examId = older.exam.id;
  assert.equal(mergeProgress({ ...empty(), sessions: { [examId]: older } }, { ...empty(), sessions: { [examId]: newer } }).sessions[examId].id, "newer");
  assert.equal(mergeProgress({ ...empty(), sessions: { [examId]: newer } }, { ...empty(), sessions: { [examId]: older } }).sessions[examId].id, "newer");
  const finished = completed("newer");
  assert.equal(mergeProgress({ ...empty(), sessions: { [examId]: newer } }, { ...empty(), attempts: [finished] }).sessions[examId], undefined);
});

const profile = (change: Partial<Profile> = {}): Profile => ({ version: 1, name: "Sam", experience: "some", accountChoice: "local", updatedAt: "2026-11-22T10:00:00.000Z", ...change });

test("the profile store round-trips, validates, and keeps unreadable data", () => {
  const storage = new MemoryStorage();
  const store = createProfileStore(); store.initialize(storage);
  assert.equal(store.getSnapshot().profile, null);
  store.save(profile());
  store.update({ examId: "network-plus-n10-009" }, "2026-11-22T11:00:00.000Z");
  const again = createProfileStore(); again.initialize(storage);
  assert.equal(again.getSnapshot().profile?.examId, "network-plus-n10-009");
  store.save(profile({ name: "  " }));
  assert.equal(store.getSnapshot().profile?.name, "", "the name is optional and trimmed");
  assert.throws(() => store.save(profile({ name: "x".repeat(61) })));

  const broken = new MemoryStorage(); broken.setItem(PROFILE_STORAGE_KEY, '{"version":2}');
  const tolerant = createProfileStore(); tolerant.initialize(broken);
  assert.equal(tolerant.getSnapshot().profile, null);
  assert.ok(tolerant.getSnapshot().warning);
  tolerant.save(profile());
  assert.equal(broken.getItem(PROFILE_STORAGE_KEY), '{"version":2}', "unreadable data is not overwritten");
  assert.equal(tolerant.getSnapshot().profile?.name, "Sam");
});

test("the newer synced profile wins", () => {
  const a = { name: "A", experience: "new" as const, updatedAt: "2026-11-22T10:00:00.000Z" };
  const b = { name: "B", experience: "working" as const, updatedAt: "2026-11-22T11:00:00.000Z" };
  assert.equal(newerProfile(a, b).name, "B");
  assert.equal(newerProfile(b, a).name, "B");
});

test("profiles keep optional age range and gender, and reject unknown values", () => {
  const storage = new MemoryStorage();
  const store = createProfileStore(); store.initialize(storage);
  store.save(profile({ ageRange: "25-34", gender: "self-describe", genderDescription: "Genderfluid" }));
  const again = createProfileStore(); again.initialize(storage);
  assert.equal(again.getSnapshot().profile?.ageRange, "25-34");
  assert.equal(again.getSnapshot().profile?.genderDescription, "Genderfluid");
  store.update({ ageRange: undefined, gender: undefined, genderDescription: undefined }, "2026-11-23T12:00:00.000Z");
  assert.equal(store.getSnapshot().profile?.ageRange, undefined, "fields can be cleared");
  assert.throws(() => store.save(profile({ ageRange: "40" as never })));
  assert.throws(() => store.save(profile({ gender: "other" as never })));
});
