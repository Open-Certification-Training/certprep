import { SavedProgressSchema, type SavedProgress } from "./progress";

const answeredKey = (item: SavedProgress["answered"][number]) => JSON.stringify([item.examId, item.revision, item.questionId]);

/**
 * Combine progress from two devices without losing either side's work.
 * Attempts and answered questions are unioned; for each exam the most recently
 * updated unfinished session wins unless that session has since been completed.
 */
export function mergeProgress(left: SavedProgress, right: SavedProgress): SavedProgress {
  const attempts = Array.from(new Map([...right.attempts, ...left.attempts].map(attempt => [attempt.id, attempt])).values())
    .sort((a, b) => b.finishedAt.localeCompare(a.finishedAt));
  const finished = new Set(attempts.map(attempt => attempt.id));
  const sessions: SavedProgress["sessions"] = {};
  for (const examId of new Set([...Object.keys(left.sessions), ...Object.keys(right.sessions)])) {
    const candidates = [left.sessions[examId], right.sessions[examId]].filter(session => session && !finished.has(session.id));
    const newest = candidates.sort((a, b) => b!.updatedAt.localeCompare(a!.updatedAt))[0];
    if (newest) sessions[examId] = newest;
  }
  const answered = Array.from(new Map([...left.answered, ...right.answered].map(item => [answeredKey(item), item])).values());
  return SavedProgressSchema.parse({ version: 1, sessions, attempts, answered });
}

export function sameProgress(left: SavedProgress, right: SavedProgress) {
  return JSON.stringify(left) === JSON.stringify(right);
}
