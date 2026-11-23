"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState, type ReactNode, type RefObject } from "react";
import { ServerIllustration } from "@/components/brand/server-illustration";
import { buttonClass } from "@/components/ui/button";
import { useAccount } from "@/features/account/account-provider";
import { ModeIcon } from "@/features/practice/components/mode-icon";
import type { Mode } from "@/features/practice/types";
import { useSessionStarter } from "@/features/practice/use-session-starter";
import { useProgress } from "@/features/progress/progress-provider";
import { examRoutes, practiceHref } from "@/lib/routes";
import { pickMotd } from "./motd";
import styles from "./home.module.css";
import { DomainsDialog, RecentSessionsDialog } from "./progress-dialogs";
import { QuizOptionsDialog, type QuizOptions } from "./quiz-options-dialog";

const modes: { mode: Mode; label: string; hint: string }[] = [
  { mode: "practice", label: "Practice", hint: "Feedback after each answer" },
  { mode: "quiz", label: "Quiz", hint: "Scored at the end" },
];

/** The returning learner's hub: pick an exam, start practice or a quiz, and see progress at a glance. */
export function HomeView() {
  const account = useAccount();
  const { profileStore } = account;
  const profile = account.profile.profile;
  const { snapshot } = useProgress();
  const id = useId();
  const examId = examRoutes.find(route => route.id === profile?.examId)?.id ?? examRoutes[0].id;
  // Keyed by exam so switching exams loads that exam's content afresh.
  const starter = useSessionStarter(examId);
  const { ready, busy, error, active } = starter;
  const [lastMode, setLastMode] = useState<Mode>("practice");
  const [quizOptions, setQuizOptions] = useState<QuizOptions | null>(null);
  const quizDialog = useRef<HTMLDialogElement>(null);
  const domainsDialog = useRef<HTMLDialogElement>(null);
  const sessionsDialog = useRef<HTMLDialogElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const illustration = useRef<SVGSVGElement>(null);
  const overlapped = useOverlap(content, illustration);
  // Practice starts straight away; Quiz first asks for its length and time limit.
  const begin = (mode: Mode) => {
    if (mode === "quiz") { quizDialog.current?.showModal(); return; }
    setLastMode(mode); void starter.start(mode);
  };
  const startQuiz = (options: QuizOptions) => {
    setLastMode("quiz"); setQuizOptions(options);
    void starter.start("quiz", { count: options.count, timeLimitMinutes: options.timeLimitMinutes ?? undefined });
  };

  const attempts = snapshot.data.attempts.filter(attempt => attempt.exam.id === examId);
  const outcomes = attempts.flatMap(attempt => attempt.outcomes);
  const correct = outcomes.filter(outcome => outcome.correct).length;
  const score = outcomes.length ? Math.round(correct / outcomes.length * 100) : null;
  const completed = new Set([
    ...snapshot.data.answered.filter(entry => entry.examId === examId).map(entry => entry.questionId),
    ...outcomes.map(outcome => outcome.questionId),
  ]).size;
  // Read once per visit; HomeView only mounts on the client, after the profile loads.
  const [now] = useState(() => new Date());
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1).toISOString();
  const motd = pickMotd({
    name: profile?.name, now, completed,
    studiedAt: snapshot.data.attempts.map(attempt => attempt.finishedAt),
    answeredRecently: attempts.filter(attempt => attempt.finishedAt >= yesterday).reduce((sum, attempt) => sum + attempt.outcomes.length, 0),
  });
  // Every domain in the question bank, so ones without answers yet still show.
  const domains = Array.from(new Map((starter.bundle?.pack.questions ?? []).flatMap(question =>
    question.domain ? [[question.domain.id, question.domain] as const] : [])).values());

  return <div className={styles.layout}>
    <div ref={content} className={styles.content}>
    <h1 className={styles.motd}>{motd.before}{motd.name && <span className={styles.name}>{motd.name}</span>}{motd.after}</h1>

    <div className={`select ${styles.exam}`}>
      <label className="sr-only" htmlFor={`${id}-exam`}>Certification</label>
      <select id={`${id}-exam`} value={examId} onChange={event => profileStore.update({ examId: event.target.value })}>
        {examRoutes.map(route => <option key={route.id} value={route.id}>{route.title.replace(/^CompTIA /, "")}</option>)}
      </select>
    </div>

    <div className={styles.modes} role="group" aria-label="Start a session" aria-busy={busy !== null || !ready}>
      {modes.map(item => active?.mode === item.mode
        ? <Link key={item.mode} href={practiceHref(examId)} className={`panel ${styles.tile}`}>
          <span className={styles.tileIcon}><ModeIcon name={item.mode} /></span>
          <span className={styles.tileLabel}>Resume {item.label.toLowerCase()}</span>
          <span className={styles.tileHint}>Question {active.currentIndex + 1} of {active.questionIds.length}</span>
        </Link>
        : <button key={item.mode} type="button" className={`panel ${styles.tile}`}
        disabled={!ready || busy !== null} onClick={() => begin(item.mode)}
        aria-describedby={active ? `${id}-replace` : undefined} aria-haspopup={item.mode === "quiz" ? "dialog" : undefined}>
        <span className={styles.tileIcon}>{busy === item.mode ? <span className={styles.spinner} aria-hidden="true" /> : <ModeIcon name={item.mode} />}</span>
        <span className={styles.tileLabel}>{item.label}</span>
        <span className={styles.tileHint}>{busy === item.mode ? "Preparing questions…" : !ready && !starter.resource.error ? "Loading…" : item.hint}</span>
      </button>)}
    </div>
    {active && <p className="sr-only" id={`${id}-replace`}>Starting a new session replaces the one in progress.</p>}
    {starter.resource.error && <p className="error-message" role="alert">
      Questions couldn’t be loaded. <button type="button" className={buttonClass("text")} onClick={starter.resource.reload}>Try again</button>
    </p>}
    {starter.library.warning && <p className="note" role="status">{starter.library.warning}</p>}
    {error && <p className="error-message" role="alert">
      {error} <button type="button" className={buttonClass("text")} disabled={busy !== null} onClick={() => void starter.start(lastMode, { review: true, ...(lastMode === "quiz" && quizOptions ? { count: quizOptions.count, timeLimitMinutes: quizOptions.timeLimitMinutes ?? undefined } : {}) })}>Review answered questions</button>
    </p>}

    <div className={styles.rows}>
      <StatRow onOpen={() => domainsDialog.current?.showModal()} label="Stats" icon={<ModeIcon name="stats" />}
        value={score === null ? "—" : `${score}%`} hint={score === null ? "See every exam domain" : `${correct} of ${outcomes.length} correct · by domain`} />
      <StatRow onOpen={() => sessionsDialog.current?.showModal()} label="Completed questions"
        value={completed.toLocaleString()} hint={attempts.length ? `${attempts.length} ${attempts.length === 1 ? "session" : "sessions"} · review recent` : "No sessions yet"} />
    </div>


    </div>

    <QuizOptionsDialog ref={quizDialog} onStart={startQuiz} />
    <DomainsDialog ref={domainsDialog} attempts={attempts} examId={examId} domains={domains} />
    <RecentSessionsDialog ref={sessionsDialog} attempts={attempts} examId={examId} completed={completed} />
    <ServerIllustration ref={illustration} className={`server-illustration ${styles.illustration}`} data-overlapped={overlapped || undefined} />
  </div>;
}

/** Whether the content runs down into the illustration pinned to the bottom of the screen. */
function useOverlap(content: RefObject<HTMLElement | null>, art: RefObject<Element | null>) {
  const [overlapped, setOverlapped] = useState(false);
  useEffect(() => {
    const measure = () => {
      if (!content.current || !art.current) return;
      // The racks start roughly a fifth of the way down the artwork's box.
      const top = art.current.getBoundingClientRect();
      setOverlapped(content.current.getBoundingClientRect().bottom > top.top + top.height * .2);
    };
    const observer = new ResizeObserver(measure);
    if (content.current) observer.observe(content.current);
    if (art.current) observer.observe(art.current);
    window.addEventListener("scroll", measure, { passive: true });
    window.addEventListener("resize", measure);
    return () => { observer.disconnect(); window.removeEventListener("scroll", measure); window.removeEventListener("resize", measure); };
  }, [content, art]);
  return overlapped;
}

function StatRow({ label, value, hint, icon, onOpen }: { label: string; value: string; hint?: string; icon?: ReactNode; onOpen: () => void }) {
  const content = <>
    <span className={styles.rowText}>
      <span className={styles.rowLabel}>{icon}{label}</span>
      {hint && <span className={styles.rowHint}>{hint}</span>}
    </span>
    <span className={styles.rowValue}>{value}</span>
    <span className={`chevron ${styles.rowChevron}`} aria-hidden="true" />
  </>;
  return <button type="button" className={`panel ${styles.row} ${styles.rowLink}`} aria-haspopup="dialog" onClick={onOpen}>{content}</button>;
}
