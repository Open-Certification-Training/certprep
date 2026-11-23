"use client";

import { useId, useMemo, useState, type ReactNode } from "react";
import { LogoMark } from "@/components/brand/logo";
import { QuestionText } from "@/components/question-text";
import { buttonClass } from "@/components/ui/button";
import { AnswerIcon, AnswerResult, AnswerVerdict, answerState, answerStateClass } from "@/features/practice/components/answer-state";
import { shuffled } from "@/features/practice/engine";
import { useExamContent } from "@/lib/content/hooks";
import type { Question } from "@/lib/content/types";
import { examRoutes } from "@/lib/routes";
import styles from "./landing.module.css";

const SAMPLE_COUNT = 3;

/**
 * Short, easy single-answer questions from the question bank, preferring ones that explain their answer
 * (any single-answer question as a last resort), taking one per domain before repeating a domain.
 */
export function pickSamples(questions: readonly Question[], count = SAMPLE_COUNT): Question[] {
  const single = questions.filter(question => question.kind === "single-choice" && !question.generation);
  const short = single.filter(question => question.prompt.length <= 200 && question.options.length <= 5);
  const easy = short.filter(question => question.difficulty === "easy");
  const explained = short.filter(question => question.explanation);
  // The published bank may have no explanations at all; short questions still make good samples.
  const pool = [easy.filter(question => question.explanation), easy, explained, short].find(candidates => candidates.length >= count) ?? single;
  const domains = new Set<string>();
  const fresh = pool.filter(question => {
    const domain = question.domain?.id ?? question.objectiveId;
    if (domains.has(domain)) return false;
    domains.add(domain);
    return true;
  });
  return [...fresh, ...pool.filter(question => !fresh.includes(question))].slice(0, count);
}

/**
 * Real questions to try on the landing page, before any setup. Picking an answer grades it straight away.
 * Nothing is saved: these answers don't count toward progress and the questions can come up again in practice.
 */
export function SampleQuestions({ onStart }: { onStart: () => void }) {
  const exam = examRoutes[0];
  const resource = useExamContent(exam.id);
  const [picks, setPicks] = useState<Record<string, string>>({});
  const [page, setPage] = useState(0);
  const questions = useMemo(() => pickSamples(resource.data?.pack.questions ?? []), [resource.data]);
  const current = questions[page];
  const last = page === questions.length - 1;
  const answered = questions.filter(question => picks[question.id]);
  const correct = answered.filter(question => question.correctOptionIds.includes(picks[question.id])).length;
  const examName = exam.title.replace(/^CompTIA /, "");

  const content = <>
    {!questions.length && <p className={styles.status} role="status">
      {resource.loading ? "Loading questions…" : "The sample questions couldn’t be loaded. You can still get started."}
    </p>}
    {/* One question at a time in the practice card: progress bar on top, Next in the action bar. There is no going back. */}
    {current && <div className={`question-card ${styles.phoneCard}`}>
      <div className="question-progress" role="progressbar" aria-label="Sample question progress" aria-valuetext={`Question ${page + 1} of ${questions.length}`} aria-valuenow={page + 1} aria-valuemin={0} aria-valuemax={questions.length}>
        <span className="question-progress-fill" style={{ transform: `scaleX(${(page + 1) / questions.length})` }} aria-hidden="true">
          <span key={current.id} className="question-progress-tip" />
        </span>
      </div>
      <div className={`question-body ${styles.body}`}>
        <SampleQuestion key={current.id} question={current} number={page + 1} count={questions.length}
          picked={picks[current.id]} onPick={optionId => setPicks(now => ({ ...now, [current.id]: optionId }))} />
      </div>
      <div className={styles.actionBar}>
        <span className={styles.score} role="status">{answered.length === questions.length && `${correct} of ${questions.length} correct`}</span>
        {last
          ? <button type="button" className={buttonClass("secondary", styles.next)} onClick={onStart}>Get started</button>
          : <button type="button" className={buttonClass("secondary", styles.next)} onClick={() => setPage(page + 1)}>Next question</button>}
      </div>
    </div>}
  </>;

  return <section className={`${styles.questions} ${styles.device}`} aria-label="Sample questions">
    <header className={styles.questionsHead}>
      <span className={styles.meta}>{examName}</span>
    </header>
    <PhoneFrame examName={examName}>{content}</PhoneFrame>
  </section>;
}

/**
 * Shows the sample questions as the app running on a phone. The frame and its status bar are decoration,
 * drawn on wide screens only; on a narrow screen the questions are a plain card.
 */
function PhoneFrame({ examName, children }: { examName: string; children: ReactNode }) {
  return <div className={styles.phone}>
    <div className={styles.screen}>
      <div className={styles.statusBar} aria-hidden="true">
        <span>9:41</span>
        <span className={styles.island} />
        <svg width="62" height="12" viewBox="0 0 62 12" fill="currentColor" focusable="false">
          <path d="M0 8h3v4H0zM5 5.5h3V12H5zM10 3h3v9h-3zM15 0h3v12h-3z" />
          <path d="M30 2.2a8.6 8.6 0 0 1 6.2 2.6l-1.4 1.5a6.6 6.6 0 0 0-9.6 0l-1.4-1.5A8.6 8.6 0 0 1 30 2.2Zm0 4a4.6 4.6 0 0 1 3.4 1.5L32 9.2a2.7 2.7 0 0 0-4 0l-1.4-1.5A4.6 4.6 0 0 1 30 6.2Zm0 3.6 1.3 1.4L30 12l-1.3-.8Z" />
          <rect x="42.5" y="1" width="16" height="10" rx="3" fill="none" stroke="currentColor" opacity="0.45" />
          <rect x="44" y="2.5" width="13" height="7" rx="1.7" />
          <path d="M60 4.2c.9.3 1.4 1 1.4 1.8s-.5 1.5-1.4 1.8Z" opacity="0.45" />
        </svg>
      </div>
      <div className={styles.appBar} aria-hidden="true">
        <LogoMark size={22} variant="mono" />
        <strong>Certprep</strong>
        <span>{examName}</span>
      </div>
      {children}
      <span className={styles.homeBar} aria-hidden="true" />
    </div>
  </div>;
}

function SampleQuestion({ question, number, count, picked, onPick }: { question: Question; number: number; count: number; picked?: string; onPick: (optionId: string) => void }) {
  const id = useId();
  const options = useMemo(() => shuffled(question.options), [question]);
  const selected = picked ? [picked] : [];

  return <article aria-labelledby={`${id}-prompt`}>
    <p className={styles.cardLabel}><span>Question {number} of {count}</span><span>{question.domain?.title ?? question.objectiveTitle}</span></p>
    <h3 className={styles.prompt} id={`${id}-prompt`}><QuestionText text={question.prompt} /></h3>
    <fieldset className="answer-options" aria-describedby={`${id}-prompt`}>
      <legend className="sr-only">Choose one answer to check it.</legend>
      {options.map(option => {
        const state = picked ? answerState(question, selected, option.id) : undefined;
        return <label key={option.id} className={`choice answer-option${state ? ` ${answerStateClass[state]}` : ""}`}>
          <input className={state ? "sr-only" : undefined} type="radio" name={`${id}-answer`} value={option.id}
            checked={picked === option.id} disabled={picked !== undefined} onChange={() => onPick(option.id)} />
          {state && <AnswerIcon state={state} multiple={false} />}
          <span className="answer-label"><QuestionText text={option.text} /></span>
          <AnswerResult state={state} />
        </label>;
      })}
    </fieldset>
    <div role="status">{picked &&
      <section className={`callout answer-feedback ${question.correctOptionIds.includes(picked) ? "" : "callout-incorrect"}`}>
        <AnswerVerdict question={question} selectedIds={selected} />
        {question.explanation && <p><QuestionText text={question.explanation} /></p>}
      </section>}
    </div>
  </article>;
}
