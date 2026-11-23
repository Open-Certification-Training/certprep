"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { AppShell } from "@/components/app-shell";
import { QuestionMeta, workshopUrl } from "@/components/question-meta";
import { QuestionText } from "@/components/question-text";
import { EmptyState, LoadingState } from "@/components/ui/page-states";
import { buttonClass } from "@/components/ui/button";
import { useSessionPack } from "@/lib/content/hooks";
import { progressHref, homeHref } from "@/lib/routes";
import { ensureSessionPack, score } from "@/features/practice/engine";
import { AnswerIcon, AnswerResult, AnswerVerdict, answerState, answerStateClass } from "@/features/practice/components/answer-state";
import type { Question } from "@/lib/content/types";
import { useProgress } from "./progress-provider";
import { shortDate, shortTime } from "./format";
import shared from "./progress-stats.module.css";
import styles from "./results-view.module.css";

function ReviewedAnswers({ question, order, selectedIds, correct }: { question: Question; order?: string[]; selectedIds: string[]; correct: boolean }) {
  const options = order?.map(id => question.options.find(option => option.id === id)).filter(option => option !== undefined) ?? question.options;
  const multiple = question.kind === "multiple-choice";
  return <>
    <ul className={`answer-options ${styles.answers}`} aria-label="Answer options">
      {options.map(option => {
        const state = answerState(question, selectedIds, option.id);
        return <li key={option.id} className={`answer-option ${answerStateClass[state]}`}>
          <AnswerIcon state={state} multiple={multiple} />
          <span className="answer-label"><QuestionText text={option.text} /></span>
          <AnswerResult state={state} />
        </li>;
      })}
    </ul>
    <div className={`callout answer-feedback ${styles.feedback} ${correct ? "" : "callout-incorrect"}`}>
      <AnswerVerdict question={question} selectedIds={selectedIds} />
      {question.explanation && <p><QuestionText text={question.explanation} /></p>}
    </div>
  </>;
}

export function ResultsView() {
  const id = useSearchParams().get("attempt");
  const { snapshot } = useProgress();
  const attempt = snapshot.data.attempts.find(attempt => attempt.id === id);
  const resource = useSessionPack(attempt);
  const [missedOnly, setMissedOnly] = useState(false);
  if (!snapshot.ready) return <AppShell><LoadingState message="Loading your results…" /></AppShell>;
  if (!attempt) return <AppShell><EmptyState title="Result not found." description="This session isn’t saved in this browser." href={progressHref()} label="View saved results" /></AppShell>;
  const result = score(attempt);
  const missedCount = result.total - result.correct;
  const pack = resource.data;
  let compatible = false;
  if (pack) { try { ensureSessionPack(attempt, pack); compatible = true; } catch { /* The score is still available from the saved attempt. */ } }
  const objectives = new Map<string, { title: string; correct: number; total: number }>();
  for (const outcome of attempt.outcomes) {
    const summary = objectives.get(outcome.objectiveId) ?? { title: outcome.objectiveTitle, correct: 0, total: 0 };
    summary.total++;
    if (outcome.correct) summary.correct++;
    objectives.set(outcome.objectiveId, summary);
  }

  return <AppShell exam={attempt.exam}>
    <header className={styles.intro}>
      <div>
        <p className={styles.meta}>{attempt.mode === "quiz" ? "Quiz results" : "Practice results"} <span aria-hidden="true">·</span> <time dateTime={attempt.finishedAt}>{shortDate(attempt.finishedAt)}, {shortTime(attempt.finishedAt)}</time></p>
        <h1>{result.correct} of {result.total} correct</h1>
        {attempt.timedOut && <p className={styles.meta}>Time ran out. Unanswered questions count as incorrect.</p>}
        <div className={styles.score}>
          <span className={styles.ring}>
            <svg viewBox="0 0 60 60" width="60" height="60" aria-hidden="true">
              <circle className={styles.track} cx="30" cy="30" r="26" />
              {result.percent > 0 && <circle cx="30" cy="30" r="26" pathLength="100" strokeDasharray={`${result.percent} 100`} transform="rotate(-90 30 30)" />}
            </svg>
            <strong>{result.percent}%</strong>
          </span>
          <span>Session accuracy</span>
        </div>
      </div>
    </header>

    {resource.loading && <LoadingState message="Loading answer explanations…" />}
    {(resource.error || (pack && !compatible)) && <section className="panel" role="status"><p>Your score is saved. The original questions and explanations are unavailable right now.</p><button className={buttonClass("text")} onClick={resource.reload}>Try loading explanations again</button></section>}
    {pack && compatible && <section aria-labelledby="review-title">
      <div className={shared.heading}>
        <h2 id="review-title">Answer review</h2>
        <div className="segmented" role="group" aria-label="Filter answers">
          <button type="button" className="segmented-item" aria-pressed={!missedOnly} onClick={() => setMissedOnly(false)} aria-controls="review-list">All {result.total}</button>
          <button type="button" className="segmented-item" aria-pressed={missedOnly} onClick={() => setMissedOnly(true)} aria-controls="review-list">Missed {missedCount}</button>
        </div>
      </div>
      <div id="review-list">
        {missedOnly && !missedCount ? <p className="panel" role="status">No missed answers this session.</p> : <ol className={`panel ${styles.list}`}>
          {attempt.questionIds.map((questionId, index) => {
            const question = pack.questions.find(question => question.id === questionId)!;
            const outcome = attempt.outcomes.find(outcome => outcome.questionId === questionId)!;
            return <li key={questionId} hidden={missedOnly && outcome.correct}>
              <details open={!outcome.correct}>
                <summary className={styles.questionSummary}>
                  <span className={`${styles.status} ${outcome.correct ? styles.correct : styles.missed}`}><span data-answer-mark={outcome.correct ? "check" : "cross"} aria-hidden="true" /></span>
                  <span><span className="sr-only">Question {index + 1}. {outcome.correct ? "Correct" : "Missed"}. </span><QuestionText text={question.prompt} /></span>
                  <span className="chevron" aria-hidden="true" />
                </summary>
                <div className={styles.detail}>
                  <p className={styles.topic}>{question.objectiveTitle}{question.secondaryObjectives && <> · also {question.secondaryObjectives.map(objective => objective.title).join(", ")}</>}</p>
                  <ReviewedAnswers question={question} order={attempt.optionOrder[questionId]} selectedIds={attempt.responses[questionId] ?? []} correct={outcome.correct} />
                  <QuestionMeta question={question} contributorUrl={workshopUrl(question)} />
                </div>
              </details>
            </li>;
          })}
        </ol>}
      </div>
    </section>}
    {objectives.size > 1 && <details className={`panel ${styles.topicResults}`}>
      <summary className={shared.disclosureSummary}>Results by topic <span className="chevron" aria-hidden="true" /></summary>
      <dl>{Array.from(objectives, ([objectiveId, topic]) => <div key={objectiveId}><dt>{topic.title}</dt><dd>{topic.correct} / {topic.total}</dd></div>)}</dl>
    </details>}
    <div className="actions"><Link className={buttonClass("primary")} href={homeHref()}>Start another session</Link><Link className={buttonClass("secondary")} href={progressHref(attempt.exam.id)}>View progress</Link></div>
    {snapshot.warning && <p className="note">Results are available in this tab.</p>}
  </AppShell>;
}
