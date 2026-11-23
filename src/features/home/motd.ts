/**
 * Picks the home screen's message of the day (MOTD) from the learner's study rhythm and the local time.
 * Pure: callers pass the clock, so the choice is testable and stable for a given day.
 */

export type MotdContext = {
  /** The learner's name; blank or missing uses the nameless wording. */
  name?: string;
  now: Date;
  /** When each finished session ended, across every exam. */
  studiedAt: readonly (string | Date)[];
  /** Distinct questions answered for the selected exam. */
  completed: number;
  /** Answers given for the selected exam since the start of yesterday. */
  answeredRecently: number;
};

export type MotdRule =
  | "first-visit" | "returning" | "long-streak" | "streak" | "again-today"
  | "late-night" | "early-morning" | "milestone" | "weekend" | "default";

/** A message of the day split around the name, so the name can be styled on its own. */
export type Motd = { rule: MotdRule; before: string; name: string | null; after: string; text: string };

/** `named` holds a `{name}` slot; `plain` reads naturally without one. `{n}` is the streak, `{count}` the milestone. */
type Message = { named: string; plain: string };

export const milestones = [100, 250, 500, 1000, 2500] as const;
const RETURNING_AFTER_DAYS = 7;
const LONG_STREAK_DAYS = 7;

const pools: Record<MotdRule, readonly Message[]> = {
  "first-visit": [
    { named: "Let’s get started, {name}!", plain: "Let’s get started!" },
    { named: "Question one awaits, {name}", plain: "Question one awaits" },
  ],
  returning: [
    { named: "Look who’s back, {name}!", plain: "Look who’s back!" },
    { named: "Good to see you again, {name}", plain: "Good to see you again" },
    { named: "The packets kept flowing while you were gone, {name}", plain: "The packets kept flowing while you were gone" },
  ],
  "long-streak": [
    { named: "{n} days straight, {name}! 🔥", plain: "{n} days straight! 🔥" },
    { named: "{n} days. You’re unstoppable, {name}", plain: "{n} days. You’re unstoppable" },
  ],
  streak: [
    { named: "Wow, {n} days in a row, {name}!", plain: "Wow, {n} days in a row!" },
    { named: "{n}-day streak, keep it rolling, {name}!", plain: "{n}-day streak, keep it rolling!" },
  ],
  "again-today": [
    { named: "Back for more, {name}?", plain: "Back for more?" },
    { named: "Round two, {name}!", plain: "Round two!" },
  ],
  "late-night": [
    { named: "Never too late to study, {name}", plain: "Never too late to study" },
    { named: "Burning the midnight oil, {name}?", plain: "Burning the midnight oil?" },
    { named: "Night owl mode: on, {name}", plain: "Night owl mode: on" },
  ],
  "early-morning": [
    { named: "Early bird gets the cert, {name}", plain: "Early bird gets the cert" },
    { named: "Up with the sunrise, {name}", plain: "Up with the sunrise" },
  ],
  milestone: [
    { named: "{count} questions down, {name}!", plain: "{count} questions down!" },
  ],
  weekend: [
    { named: "Weekend study session? Respect, {name}", plain: "Weekend study session? Respect" },
  ],
  default: [
    { named: "{timeOfDay}, {name}", plain: "{timeOfDay}!" },
    { named: "You got this, {name}", plain: "You got this" },
    { named: "Welcome back, {name}!", plain: "Welcome back!" },
    { named: "Ready to level up, {name}?", plain: "Ready to level up?" },
  ],
};

const DAY_MS = 86_400_000;

/** Local calendar day as a sortable number of days, unaffected by daylight-saving shifts. */
function localDay(date: Date) {
  return Math.round(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / DAY_MS);
}

/** Consecutive local days with a finished session, ending today or yesterday; 0 otherwise. */
export function studyStreak(studiedAt: readonly (string | Date)[], now: Date) {
  const days = new Set(studiedAt.map(value => localDay(new Date(value))));
  const today = localDay(now);
  let day = days.has(today) ? today : today - 1;
  let streak = 0;
  while (days.has(day)) { streak += 1; day -= 1; }
  return streak;
}

/** Whole local days since the most recent session, or null if there is none. */
export function daysSinceStudy(studiedAt: readonly (string | Date)[], now: Date) {
  if (!studiedAt.length) return null;
  const latest = Math.max(...studiedAt.map(value => localDay(new Date(value))));
  return localDay(now) - latest;
}

/** The milestone crossed by the answers given since the start of yesterday, if any. */
export function reachedMilestone(completed: number, answeredRecently: number) {
  const before = completed - answeredRecently;
  return [...milestones].reverse().find(milestone => before < milestone && milestone <= completed) ?? null;
}

function chooseRule(context: MotdContext, streak: number, since: number | null): MotdRule {
  const hour = context.now.getHours();
  const weekday = context.now.getDay();
  if (since === null) return "first-visit";
  if (since >= RETURNING_AFTER_DAYS) return "returning";
  if (streak >= LONG_STREAK_DAYS) return "long-streak";
  if (streak >= 2) return "streak";
  if (since === 0) return "again-today";
  if (hour >= 23 || hour < 4) return "late-night";
  if (hour >= 5 && hour < 9) return "early-morning";
  if (reachedMilestone(context.completed, context.answeredRecently) !== null) return "milestone";
  if (weekday === 0 || weekday === 6) return "weekend";
  return "default";
}

/** Small deterministic hash, so the pick holds for the day instead of changing each render. */
function hash(value: string) {
  let result = 2166136261;
  for (let index = 0; index < value.length; index += 1) result = Math.imul(result ^ value.charCodeAt(index), 16777619);
  return result >>> 0;
}

function timeOfDay(hour: number) {
  return hour >= 5 && hour < 12 ? "Good morning" : hour >= 12 && hour < 18 ? "Good afternoon" : "Good evening";
}

export function pickMotd(context: MotdContext): Motd {
  const name = context.name?.trim() || null;
  const streak = studyStreak(context.studiedAt, context.now);
  const since = daysSinceStudy(context.studiedAt, context.now);
  const rule = chooseRule(context, streak, since);
  const pool = pools[rule];
  const message = pool[hash(`${localDay(context.now)}|${rule}`) % pool.length];
  const milestone = reachedMilestone(context.completed, context.answeredRecently);
  const fill = (template: string) => template
    .replaceAll("{n}", String(streak))
    .replaceAll("{count}", (milestone ?? context.completed).toLocaleString())
    .replaceAll("{timeOfDay}", timeOfDay(context.now.getHours()));
  if (!name) { const text = fill(message.plain); return { rule, before: text, name: null, after: "", text }; }
  const [before, after = ""] = fill(message.named).split("{name}");
  return { rule, before, name, after, text: `${before}${name}${after}` };
}
