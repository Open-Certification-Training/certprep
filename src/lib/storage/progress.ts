import { z } from "zod";
import { AttemptSchema, SessionSchema, type Attempt, type Session } from "@/features/practice/types";
import { rememberAnswers } from "@/features/practice/selection";

export const STORAGE_KEY = "oct.progress.v1";
export const SavedProgressSchema = z.object({
  version: z.literal(1),
  sessions: z.record(z.string(), SessionSchema),
  attempts: z.array(AttemptSchema),
  answered: z.array(z.object({ examId: z.string().min(1), revision: z.string().min(1), questionId: z.string().min(1) })).default([]),
}).refine(data => Object.entries(data.sessions).every(([key, session]) => key === session.exam.id) && new Set(data.attempts.map(attempt => attempt.id)).size === data.attempts.length);

export type SavedProgress = z.infer<typeof SavedProgressSchema>;
export type ProgressSnapshot = { ready: boolean; data: SavedProgress; warning: string | null };
export type StorageAccess = Pick<Storage, "getItem" | "setItem">;
const empty = (): SavedProgress => ({ version: 1, sessions: {}, attempts: [], answered: [] });
const serverSnapshot: ProgressSnapshot = { ready: false, data: empty(), warning: null };

export function parseSavedProgress(raw: string | null): SavedProgress {
  return raw === null ? empty() : SavedProgressSchema.parse(JSON.parse(raw));
}

export function createProgressStore() {
  let snapshot: ProgressSnapshot = serverSnapshot;
  let storage: StorageAccess | null = null;
  let writable = false;
  const listeners = new Set<() => void>();
  const publish = (next: ProgressSnapshot) => { snapshot = next; listeners.forEach(listener => listener()); };

  function initialize(access: StorageAccess | null) {
    storage = access;
    writable = access !== null;
    if (!access) {
      publish({ ready: true, data: snapshot.data, warning: "Browser storage is unavailable. You can keep practicing, but progress will only last in this tab." });
      return;
    }
    try { publish({ ready: true, data: parseSavedProgress(access.getItem(STORAGE_KEY)), warning: null }); }
    catch {
      writable = false;
      publish({ ready: true, data: snapshot.data, warning: "Saved progress could not be read. Your existing data has been kept, and new progress will only last in this tab." });
    }
  }

  function update(change: (data: SavedProgress) => SavedProgress) {
    if (!snapshot.ready) throw new Error("Progress storage is still loading.");
    // Read before writes so completed sessions from another tab are retained.
    let previous = snapshot.data;
    if (storage && writable) {
      try { previous = parseSavedProgress(storage.getItem(STORAGE_KEY)); }
      catch {
        writable = false;
        publish({ ...snapshot, warning: "Saved progress changed unexpectedly. Existing data has been kept; new progress will only last in this tab." });
      }
    }
    const data = SavedProgressSchema.parse(change(previous));
    let warning = snapshot.warning;
    if (storage && writable) {
      try { storage.setItem(STORAGE_KEY, JSON.stringify(data)); }
      catch {
        writable = false;
        warning = "Your browser could not save this progress. You can continue, but new progress will only last in this tab.";
      }
    }
    publish({ ready: true, data, warning });
  }

  return {
    initialize,
    refresh() { if (writable) initialize(storage); },
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    getSnapshot: () => snapshot,
    getServerSnapshot: () => serverSnapshot,
    /** Apply a validated whole-record change, e.g. merging progress synchronized from an account. */
    apply: update,
    saveActiveSession(session: Session) {
      update(data => ({ ...data, answered: rememberAnswers(data.sessions[session.exam.id] ? rememberAnswers(data.answered, data.sessions[session.exam.id]) : data.answered, session), sessions: { ...data.sessions, [session.exam.id]: session } }));
    },
    saveAttempt(attempt: Attempt) {
      update(data => {
        const sessions = { ...data.sessions };
        if (sessions[attempt.exam.id]?.id === attempt.id) delete sessions[attempt.exam.id];
        return { ...data, sessions, answered: rememberAnswers(data.answered, attempt), attempts: [attempt, ...data.attempts.filter(item => item.id !== attempt.id)].sort((a,b) => b.finishedAt.localeCompare(a.finishedAt)) };
      });
    },
  };
}

export type ProgressStore = ReturnType<typeof createProgressStore>;
