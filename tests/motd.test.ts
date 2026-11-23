import test from "node:test";
import assert from "node:assert/strict";
import { daysSinceStudy, pickMotd, reachedMilestone, studyStreak, type MotdContext } from "../src/features/home/motd";

// Local-time dates, so the tests hold in any timezone. Mon 23 Nov 2026.
const at = (day: number, hour = 14, minute = 0) => new Date(2026, 10, day, hour, minute);
const context = (change: Partial<MotdContext> = {}): MotdContext =>
  ({ name: "Sam", now: at(23), studiedAt: [at(20)], completed: 40, answeredRecently: 0, ...change });

test("streak counts consecutive local days ending today or yesterday", () => {
  assert.equal(studyStreak([], at(23)), 0);
  assert.equal(studyStreak([at(23, 9)], at(23)), 1);
  assert.equal(studyStreak([at(22), at(21), at(21, 8), at(20)], at(23)), 3);
  assert.equal(studyStreak([at(21), at(20)], at(23)), 0);
  assert.equal(studyStreak([at(23), at(22), at(20)], at(23)), 2);
});

test("streak days follow local midnight, not elapsed hours", () => {
  assert.equal(studyStreak([at(22, 23, 59)], at(23, 0, 1)), 1);
  assert.equal(daysSinceStudy([at(22, 23, 59)], at(23, 0, 1)), 1);
  assert.equal(daysSinceStudy([at(23, 0, 1)], at(23, 23, 59)), 0);
  assert.equal(daysSinceStudy([], at(23)), null);
});

test("milestones fire only when recent answers cross them", () => {
  assert.equal(reachedMilestone(105, 10), 100);
  assert.equal(reachedMilestone(105, 4), null);
  assert.equal(reachedMilestone(260, 200), 250);
});

test("MOTD rules apply in priority order", () => {
  assert.equal(pickMotd(context({ studiedAt: [] })).rule, "first-visit");
  assert.equal(pickMotd(context({ studiedAt: [at(10), at(9)], now: at(23, 23) })).rule, "returning");
  const week = [17, 18, 19, 20, 21, 22, 23].map(day => at(day, 8));
  assert.equal(pickMotd(context({ studiedAt: week })).rule, "long-streak");
  assert.equal(pickMotd(context({ studiedAt: [at(22), at(21)], now: at(23, 23) })).rule, "streak");
  assert.equal(pickMotd(context({ studiedAt: [at(23, 9)], now: at(23, 23) })).rule, "again-today");
  assert.equal(pickMotd(context({ now: at(23, 23, 30) })).rule, "late-night");
  assert.equal(pickMotd(context({ now: at(23, 2) })).rule, "late-night");
  assert.equal(pickMotd(context({ now: at(23, 6) })).rule, "early-morning");
  assert.equal(pickMotd(context({ completed: 102, answeredRecently: 10 })).rule, "milestone");
  assert.equal(pickMotd(context({ now: at(21), studiedAt: [at(18)] })).rule, "weekend");
  assert.equal(pickMotd(context()).rule, "default");
});

test("streak and milestone counts appear in the message", () => {
  assert.match(pickMotd(context({ studiedAt: [at(23), at(22), at(21)] })).text, /\b3\b/);
  assert.match(pickMotd(context({ completed: 102, answeredRecently: 10 })).text, /^100 questions down, Sam!$/);
});

test("the name is split out for styling, and blank names use nameless wording", () => {
  const named = pickMotd(context());
  assert.equal(named.name, "Sam");
  assert.equal(`${named.before}${named.name}${named.after}`, named.text);
  for (const name of [undefined, "", "   "]) {
    const plain = pickMotd(context({ name }));
    assert.equal(plain.name, null);
    assert.equal(plain.after, "");
    assert.doesNotMatch(plain.text, /\{|, [!?]|,$|^,/);
  }
});

test("the pick holds for a day and can vary between days", () => {
  assert.equal(pickMotd(context({ now: at(23, 12) })).text, pickMotd(context({ now: at(23, 17) })).text);
  const texts = new Set(Array.from({ length: 14 }, (_, offset) =>
    pickMotd(context({ now: at(16 + offset, 14), studiedAt: [at(10 + offset)] })).text));
  assert.ok(texts.size > 1);
});
