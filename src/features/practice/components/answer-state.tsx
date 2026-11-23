import type { Question } from "@/lib/content/types";
import { QuestionText } from "@/components/question-text";

/** How one option relates to the learner's response after grading. */
export type AnswerState = "hit" | "wrong" | "missed" | "other";

export function answerState(question: Question, selectedIds: string[], optionId: string): AnswerState {
  const picked = selectedIds.includes(optionId);
  const right = question.correctOptionIds.includes(optionId);
  return picked && right ? "hit" : picked ? "wrong" : right ? "missed" : "other";
}

/** Row class for each state; styles live with .answer-option in globals.css. */
export const answerStateClass: Record<AnswerState, string> = {
  hit: "correct",
  wrong: "incorrect",
  missed: "missed-answer",
  other: "dimmed",
};

const labels: Record<AnswerState, string> = {
  hit: "Your answer",
  wrong: "Your answer",
  missed: "Correct answer",
  other: "",
};
/** Spoken after the visible label; the icon and color carry this visually. */
const spoken: Partial<Record<AnswerState, string>> = { hit: ", correct", wrong: ", incorrect" };

/** Replaces the radio or checkbox once an answer is graded: a check on a right pick, a cross on a wrong one. */
export function AnswerIcon({ state, multiple }: { state: AnswerState; multiple: boolean }) {
  // Only the learner's own picks get a mark. A correct answer they didn't pick stays an empty circle;
  // its green row and "Correct answer" label point it out.
  const mark = state === "wrong" ? "cross" : state === "hit" ? "check" : undefined;
  return <span className="answer-icon" data-answer-mark={mark} data-shape={multiple ? "square" : "round"} aria-hidden="true" />;
}

/**
 * The right-hand label. A hidden copy of the longest label always reserves its column,
 * so answer text wraps identically before and after grading and rows never change size.
 */
export function AnswerResult({ state }: { state?: AnswerState }) {
  const label = state ? labels[state] : "";
  return <span className="answer-result">
    <span className="answer-reserve" aria-hidden="true">{labels.missed}</span>
    {label && <span>{label}{state && spoken[state] && <span className="sr-only">{spoken[state]}</span>}</span>}
  </span>;
}

function plural(count: number, one: string, many: string) {
  return `${count} ${count === 1 ? one : many}`;
}

/** One-line summary of a graded question. Shown in the feedback area below the options, never above them. */
export function AnswerVerdict({ question, selectedIds }: { question: Question; selectedIds: string[] }) {
  const correctIds = question.correctOptionIds;
  const hits = selectedIds.filter(id => correctIds.includes(id)).length;
  const wrong = selectedIds.length - hits;
  const missed = correctIds.length - hits;
  const correct = wrong === 0 && missed === 0;
  const single = correctIds.length === 1;
  const answer = single ? question.options.find(option => option.id === correctIds[0]) : undefined;

  let message;
  if (correct) message = "Correct.";
  // Only a timed-out quiz leaves questions unanswered.
  else if (!selectedIds.length) message = answer ? <>Not answered. The correct answer is <strong><QuestionText text={answer.text} /></strong>.</> : "Not answered. The correct answers are marked below.";
  else if (answer) message = <>Not quite. The correct answer is <strong><QuestionText text={answer.text} /></strong>.</>;
  else if (hits > 0) {
    const parts = [missed > 0 && plural(missed, "correct answer missed", "correct answers missed"), wrong > 0 && plural(wrong, "incorrect pick", "incorrect picks")].filter(Boolean);
    message = `Partly right: ${parts.join(", ")}.`;
  } else message = "Not quite. The correct answers are marked below.";

  return <span className={`answer-verdict ${correct ? "correct" : "incorrect"}`}>
    <span className="answer-verdict-icon" data-answer-mark={correct ? "check" : "cross"} aria-hidden="true" />
    <span>{message}</span>
  </span>;
}
