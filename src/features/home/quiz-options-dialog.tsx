"use client";

import { useId, useState, type FormEvent, type Ref } from "react";
import { buttonClass } from "@/components/ui/button";
import { DialogClose } from "@/components/ui/dialog-close";
import styles from "./quiz-options-dialog.module.css";
import { QUIZ_OPTIONS_STORAGE_KEY } from "@/lib/storage/local-data";

export type QuizOptions = { count: number; timeLimitMinutes: number | null };

const counts = [5, 10, 25, 50, 90] as const;
const timeLimits = [null, 10, 15, 30, 60, 90] as const;
const defaults: QuizOptions = { count: 10, timeLimitMinutes: 15 };
const key = QUIZ_OPTIONS_STORAGE_KEY;

function remembered(): QuizOptions {
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? "null") as Partial<QuizOptions> | null;
    return {
      count: counts.find(value => value === saved?.count) ?? defaults.count,
      timeLimitMinutes: saved && timeLimits.includes(saved.timeLimitMinutes as never) ? saved.timeLimitMinutes ?? null : defaults.timeLimitMinutes,
    };
  } catch { return defaults; }
}

/**
 * Asks for a quiz's length and time limit before it starts. Opened with `showModal()` on the ref.
 * The last choice is remembered in this browser.
 */
export function QuizOptionsDialog({ ref, onStart }: { ref: Ref<HTMLDialogElement>; onStart: (options: QuizOptions) => void }) {
  const id = useId();
  const [options, setOptions] = useState<QuizOptions>(defaults);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try { localStorage.setItem(key, JSON.stringify(options)); } catch { /* Still starts; the choice just isn't remembered. */ }
    event.currentTarget.closest("dialog")?.close();
    onStart(options);
  }

  return <dialog ref={ref} className={`dialog ${styles.dialog}`} aria-labelledby={`${id}-title`}
    // Re-read the saved choice each time the dialog opens.
    onToggle={event => { if ((event.nativeEvent as ToggleEvent).newState === "open") setOptions(remembered()); }}>
    <div className="dialog-header">
      <h2 id={`${id}-title`}>Quiz settings</h2>
      <DialogClose label="Close quiz settings" />
    </div>

    <form className={styles.form} onSubmit={submit}>
      <fieldset className={styles.field}>
        <legend>Number of questions</legend>
        <div className={`segmented ${styles.choices}`}>
          {counts.map(value => <label key={value}>
            <input className="sr-only" type="radio" name="count" checked={options.count === value} onChange={() => setOptions({ ...options, count: value })} />
            <span className="segmented-item">{value}</span>
          </label>)}
        </div>
        <p className={styles.hint}>Uses new questions first. If fewer are left, the quiz is shorter.</p>
      </fieldset>

      <fieldset className={styles.field}>
        <legend>Time limit</legend>
        <div className={`segmented ${styles.choices}`}>
          {timeLimits.map(value => <label key={value ?? "none"}>
            <input className="sr-only" type="radio" name="time" checked={options.timeLimitMinutes === value} onChange={() => setOptions({ ...options, timeLimitMinutes: value })} />
            <span className="segmented-item">{value === null ? "None" : `${value} min`}</span>
          </label>)}
        </div>
        <p className={styles.hint}>When time runs out, the quiz ends and unanswered questions count as incorrect. The real exam allows 90 minutes for up to 90 questions.</p>
      </fieldset>

      <div className={styles.actions}>
        <button className={buttonClass("primary")} type="submit" autoFocus>Start quiz</button>
      </div>
    </form>
  </dialog>;
}
