import { readFileSync } from "node:fs";
import { CatalogSchema, QuestionPackSchema } from "../src/lib/content/schema";
import { createSession, completeSession, answerQuestion, checkQuestion } from "../src/features/practice/engine";
import type { Mode } from "../src/features/practice/types";

export const catalogFixture: unknown = JSON.parse(readFileSync(new URL("./fixtures/catalog.json", import.meta.url), "utf8"));
export const packFixture: unknown = JSON.parse(readFileSync(new URL("./fixtures/network-plus-preview-v1.json", import.meta.url), "utf8"));
export const exam = CatalogSchema.parse(catalogFixture).exams[0];
export const pack = { ...QuestionPackSchema.parse(packFixture), sourceUrl: "http://127.0.0.1:4101/network-plus-preview-v1.json" };
export function session(mode: Mode = "quiz", id = "session-1") {
  return createSession(exam, pack, mode, { id, now: "2026-11-01T12:00:00.000Z", random: () => 0.25 });
}
export function completed(id = "session-1") {
  let active = session("quiz", id);
  for (const question of pack.questions) active = answerQuestion(active, pack, question.id, question.correctOptionIds);
  return completeSession(active, pack, "2026-11-01T12:10:00.000Z");
}
export function completedPractice() {
  let active = session("practice");
  for (const question of pack.questions) {
    active = answerQuestion(active, pack, question.id, question.correctOptionIds);
    active = checkQuestion(active, question.id);
  }
  return completeSession(active, pack);
}
export class MemoryStorage {
  data = new Map<string, string>();
  getItem(key: string) { return this.data.get(key) ?? null; }
  setItem(key: string, value: string) { this.data.set(key, value); }
}
