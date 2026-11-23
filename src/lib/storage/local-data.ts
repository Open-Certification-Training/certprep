import { GENERATED_STORAGE_KEY } from "./generated";
import { PROFILE_STORAGE_KEY } from "./profile";
import { STORAGE_KEY } from "./progress";

export const QUIZ_OPTIONS_STORAGE_KEY = "certprep.quiz-options";

/** Everything the learner has built up in this browser. Display preferences (theme, keyboard shortcuts) are not learner data and stay. */
export const LOCAL_DATA_KEYS = [STORAGE_KEY, PROFILE_STORAGE_KEY, GENERATED_STORAGE_KEY, QUIZ_OPTIONS_STORAGE_KEY] as const;

/** Removes the learner's profile, progress, generated questions and quiz options from this browser. Throws if storage refuses. */
export function clearLocalData(storage: Pick<Storage, "removeItem">) {
  for (const key of LOCAL_DATA_KEYS) storage.removeItem(key);
}
