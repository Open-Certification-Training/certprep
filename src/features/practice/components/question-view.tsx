"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { type RefObject, useEffect, useLayoutEffect, useRef, useState } from "react";
import { AppShell } from "@/components/app-shell";
import { useSettings } from "@/components/settings";
import { QuestionMeta, workshopUrl } from "@/components/question-meta";
import { QuestionText } from "@/components/question-text";
import { ContentFailure, EmptyState, LoadingState } from "@/components/ui/page-states";
import { useProgress } from "@/features/progress/progress-provider";
import { buttonClass } from "@/components/ui/button";
import { breakpoints } from "@/lib/breakpoints";
import { useSessionPack } from "@/lib/content/hooks";
import { resultsHref, homeHref } from "@/lib/routes";
import { answerQuestion, checkQuestion, completeSession, ensureSessionPack, isCorrect, sessionDeadline } from "../engine";
import { AnswerIcon, AnswerResult, AnswerVerdict, answerState, answerStateClass } from "./answer-state";
import { shortcutKeys, useQuestionShortcuts, useShortcutsEnabled } from "./use-question-shortcuts";
import type { LoadedPack } from "@/lib/content/types";
import type { Session } from "../types";
import styles from "./question-view.module.css";

const compactLayout = breakpoints.md;

export function QuestionView({ examId }: { examId: string }) {
  const { snapshot } = useProgress();
  const session = snapshot.data.sessions[examId];
  const resource = useSessionPack(session);
  const questionContent = useRef<HTMLDivElement>(null);
  const previousQuestionId = useRef<string | undefined>(undefined);
  const questionId = session?.questionIds[session.currentIndex];
  useLayoutEffect(() => {
    const content = questionContent.current;
    if (!content) {
      previousQuestionId.current = undefined;
      return;
    }
    if (previousQuestionId.current && previousQuestionId.current !== questionId) {
      content.classList.add("question-enter");
    }
    previousQuestionId.current = questionId;
    content.querySelector("h1")?.focus();
  }, [questionId, resource.data]);

  if (!snapshot.ready) return <AppShell><LoadingState message="Restoring your session…" /></AppShell>;
  if (!session) return <AppShell examId={examId}><EmptyState title="No session to resume." description="Start practice or a quiz from the home screen." href={homeHref()} label="Go to home" /></AppShell>;
  if (resource.error) return <AppShell exam={session.exam}><ContentFailure error={resource.error} retry={resource.reload} title="Questions couldn’t be loaded." /><p className="note">Your saved answers are still here.</p></AppShell>;
  const pack = resource.data;
  if (!pack) return <AppShell exam={session.exam}><LoadingState message="Loading your saved questions…" /></AppShell>;
  try { ensureSessionPack(session, pack); }
  catch {
    return <AppShell exam={session.exam}><EmptyState title="These questions have changed." description="The original version of this session is no longer available. Your completed results are still saved." href={homeHref()} label="Start a new session" /></AppShell>;
  }
  // AppShell wraps the screen from outside so QuestionScreen can use its settings dialog.
  return <AppShell exam={session.exam} fill><QuestionScreen session={session} pack={pack} contentRef={questionContent} /></AppShell>;
}

function QuestionScreen({ session, pack, contentRef }: { session: Session; pack: LoadedPack; contentRef: RefObject<HTMLDivElement | null> }) {
  const router = useRouter();
  const { store } = useProgress();
  const [error, setError] = useState<string | null>(null);
  const [shortcutsOn] = useShortcutsEnabled();
  const settings = useSettings();
  const id = session.questionIds[session.currentIndex];
  const question = pack.questions.find(question => question.id === id)!;
  const options = session.optionOrder[id].map(id => question.options.find(option => option.id === id)!);
  const multiple = question.kind === "multiple-choice";
  const selected = session.responses[id] ?? [];
  const checked = session.mode === "practice" && session.checkedQuestionIds.includes(id);
  const correct = isCorrect(question, selected);
  const position = session.currentIndex + 1;
  const questionCount = session.questionIds.length;
  const last = session.currentIndex === session.questionIds.length - 1;
  const needsCheck = session.mode === "practice" && !checked;
  const advanceLabel = last ? (session.mode === "quiz" ? "Finish quiz" : "See results") : "Next question";
  const remaining = useRemaining(sessionDeadline(session), () => perform(() => {
    // Time's up: score what's answered and show the results.
    const attempt = completeSession(session, pack, undefined, { timedOut: true });
    store.saveAttempt(attempt);
    router.push(resultsHref(attempt.id));
  }));

  function perform(operation: () => void) {
    setError(null);
    try { operation(); } catch (error) { setError(error instanceof Error ? error.message : "That change could not be saved."); }
  }
  function select(optionId: string) {
    const answers = !multiple ? [optionId] : selected.includes(optionId) ? selected.filter(id => id !== optionId) : [...selected, optionId];
    perform(() => {
      const updated = answerQuestion(session, pack, id, answers);
      if (!multiple && window.matchMedia(compactLayout).matches) {
        // Practice: tapping a single answer on a phone checks it straight away.
        if (needsCheck) return store.saveActiveSession(checkQuestion(updated, id));
      }
      store.saveActiveSession(updated);
    });
  }
  function goTo(index: number) {
    perform(() => store.saveActiveSession({ ...session, currentIndex: index, updatedAt: new Date().toISOString() }));
  }
  function next() {
    if (last) {
      perform(() => {
        const attempt = completeSession(session, pack);
        store.saveAttempt(attempt);
        router.push(resultsHref(attempt.id));
      });
    } else goTo(position);
  }

  function primary() {
    if (!selected.length) return;
    if (needsCheck) perform(() => store.saveActiveSession(checkQuestion(session, id)));
    else next();
  }
  useQuestionShortcuts(shortcutsOn, {
    choose(index) {
      const option = options[index];
      if (!option || checked) return;
      select(option.id);
      document.querySelectorAll<HTMLInputElement>(".answer-option input")[index]?.focus();
    },
    primary,
    previous() { if (session.currentIndex > 0) goTo(session.currentIndex - 1); },
    help() { settings.open("shortcuts"); },
  });

  return <div className={styles.screen}>
    <div className={styles.navigation}>
      <span>Question <strong>{position}</strong> of {questionCount}</span>
      <span className={styles.tools}>
      {remaining !== null && <span className={styles.timer} role="timer" data-low={remaining < 60_000 || undefined}>
        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="13" r="8" /><path d="M12 9v4l2.5 2.5M9.5 2.5h5" /></svg>
        <span className="sr-only">Time left: </span><strong>{formatRemaining(remaining)}</strong>
      </span>}
      <button type="button" className={styles.shortcuts} onClick={() => settings.open("shortcuts")} aria-keyshortcuts={shortcutsOn ? "?" : undefined}>
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><rect x="2.5" y="6" width="19" height="12" rx="2" /><path d="M6.5 10h.01M10 10h.01M14 10h.01M17.5 10h.01M7.5 14h9" /></svg>
        Shortcuts
      </button>
      <Link className={styles.exit} href={homeHref()}>
        <svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M10 4H5a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h5m6-13 5 5-5 5m-8-5h13" /></svg>
        Save &amp; exit
      </Link>
      </span>
    </div>
    <section className={`question-card ${styles.card}`} aria-labelledby="question-prompt">
      <div className="question-progress" role="progressbar" aria-label="Session progress" aria-valuetext={`Question ${position} of ${questionCount}`} aria-valuenow={position} aria-valuemin={0} aria-valuemax={questionCount}>
        <span className="question-progress-fill" style={{ transform: `scaleX(${position / questionCount})` }} aria-hidden="true">
          <span key={id} className="question-progress-tip" />
        </span>
      </div>
      <div className={`question-body ${styles.body}`}>
        <div key={id} ref={contentRef}>
          <h1 className={`question-prompt ${styles.prompt}`} id="question-prompt" tabIndex={-1}><QuestionText text={question.prompt} /></h1>
          <QuestionMeta question={question} contributorUrl={workshopUrl(question)} />
          <fieldset className={`answer-options ${styles.options}`} aria-describedby="question-prompt" >
            {/* The legend keeps the same text after grading so the options never move. */}
            <legend className={multiple ? undefined : styles.singleLegend}>
              {multiple ? "Select all that apply." : <>Choose one answer<span className={styles.mobileCue}>{session.mode === "practice" && " to check it"}</span>.</>}
            </legend>
            {options.map((option, index) => {
              const picked = selected.includes(option.id);
              const state = checked ? answerState(question, selected, option.id) : undefined;
              return <label key={option.id} className={`choice answer-option${state ? ` ${answerStateClass[state]}` : ""}`}>
                <input className={state ? "sr-only" : undefined} aria-keyshortcuts={shortcutsOn && index < 9 ? String(index + 1) : undefined} type={multiple ? "checkbox" : "radio"} name={question.id} value={option.id} checked={picked} disabled={checked}
                  onChange={() => select(option.id)}
                  onClick={() => {
                    // A saved, ungraded desktop pick can be checked again on mobile.
                    if (picked && !multiple && needsCheck && window.matchMedia(compactLayout).matches) select(option.id);
                  }} />
                {state && <AnswerIcon state={state} multiple={multiple} />}
                <span className="answer-label">{shortcutsOn && index < 9 && <kbd className="key-hint" aria-hidden="true">{index + 1}</kbd>}<QuestionText text={option.text} /></span>
                <AnswerResult state={state} />
              </label>;
            })}
          </fieldset>
        </div>
        {/* Feedback fills the space below the options; it never moves the options or the action bar. */}
        <div role="status" className={styles.feedback}>{checked &&
          <section className={`callout answer-feedback ${correct ? "" : "callout-incorrect"}`}>
            <AnswerVerdict question={question} selectedIds={selected} />
            {question.explanation && <p><QuestionText text={question.explanation} /></p>}
          </section>}
        </div>
        {error && <p className="error-message" role="alert">{error}</p>}
      </div>
      {/* Pinned to the bottom of the screen; the primary button keeps a fixed width and position on every question. */}
      <div className={styles.actionBar}>
        {session.currentIndex > 0 && <button type="button" className={buttonClass("text")} aria-keyshortcuts={shortcutsOn ? `${shortcutKeys.previous} Shift+Enter` : undefined} onClick={() => goTo(session.currentIndex - 1)}>
          Previous{shortcutsOn && <kbd className="button-key" aria-hidden="true">{shortcutKeys.previous}</kbd>}
        </button>}
        <button type="button" className={buttonClass("primary", `question-action ${styles.primary}`)} disabled={!selected.length}
          aria-keyshortcuts={shortcutKeys.advance} onClick={primary}>
          {needsCheck ? "Check answer" : advanceLabel}
          {shortcutsOn && <kbd className="button-key" aria-hidden="true">{shortcutKeys.advance}</kbd>}
        </button>
      </div>
    </section>
  </div>;
}

/** Milliseconds until `deadline`, ticking each second; calls `onExpire` once when it reaches zero. Null when untimed. */
function useRemaining(deadline: number | null, onExpire: () => void) {
  const [now, setNow] = useState(() => Date.now());
  const expire = useRef(onExpire);
  useLayoutEffect(() => { expire.current = onExpire; });
  useEffect(() => {
    if (deadline === null) return;
    let fired = false;
    const tick = () => {
      const current = Date.now();
      setNow(current);
      if (!fired && current >= deadline) { fired = true; expire.current(); }
    };
    const first = window.setTimeout(tick, 0);
    const timer = window.setInterval(tick, 1000);
    return () => { window.clearTimeout(first); window.clearInterval(timer); };
  }, [deadline]);
  return deadline === null ? null : Math.max(0, deadline - now);
}

function formatRemaining(ms: number) {
  const total = Math.ceil(ms / 1000);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor(total / 60) % 60;
  const seconds = String(total % 60).padStart(2, "0");
  return hours ? `${hours}:${String(minutes).padStart(2, "0")}:${seconds}` : `${minutes}:${seconds}`;
}
