"use client";

import Link from "next/link";
import { useId, type ReactNode, type Ref } from "react";
import { buttonClass } from "@/components/ui/button";
import { DialogClose } from "@/components/ui/dialog-close";
import type { Attempt } from "@/features/practice/types";
import { shortDate, shortTime } from "@/features/progress/format";
import { summarizeProgress } from "@/features/progress/statistics";
import { progressHref, resultsHref } from "@/lib/routes";
import styles from "./progress-dialogs.module.css";

type Domain = { id: string; title: string };

function ProgressDialog({ ref, title, lede, footer, children }: { ref: Ref<HTMLDialogElement>; title: string; lede: string; footer: ReactNode; children: ReactNode }) {
  const id = useId();
  return <dialog ref={ref} className={`dialog ${styles.dialog}`} aria-labelledby={`${id}-title`} aria-describedby={`${id}-lede`}>
    <div className="dialog-header">
      <h2 id={`${id}-title`}>{title}</h2>
      <DialogClose label={`Close ${title.toLowerCase()}`} />
    </div>
    <p id={`${id}-lede`} className={styles.lede}>{lede}</p>
    {children}
    <div className={styles.footer}>{footer}</div>
  </dialog>;
}

function Meter({ percent, label }: { percent: number | null; label: string }) {
  return <span className={styles.meter} role="img" aria-label={label}>
    <span style={{ inlineSize: `${percent ?? 0}%` }} />
  </span>;
}

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** Accuracy in every domain of the exam, practice and quizzes combined. Domains with no answers yet are listed too. */
export function DomainsDialog({ ref, attempts, examId, domains }: { ref: Ref<HTMLDialogElement>; attempts: Attempt[]; examId: string; domains: Domain[] }) {
  const stats = summarizeProgress(attempts, examId);
  const answered = new Map(stats.domains.map(domain => [domain.code ?? domain.title, domain]));
  const rows = [
    ...domains.map(domain => ({ id: domain.id, title: domain.title, stats: answered.get(domain.id) })),
    // Answers whose domain isn't in the current question bank (older content, or uncategorized).
    ...stats.domains.filter(domain => !domains.some(known => known.id === domain.code)).map(domain => ({ id: domain.code, title: domain.title, stats: domain })),
  ].sort((a, b) => (a.id ?? "~").localeCompare(b.id ?? "~", undefined, { numeric: true }));
  const weakest = rows.filter(row => row.stats?.percent != null).toSorted((a, b) => a.stats!.percent! - b.stats!.percent!)[0];

  return <ProgressDialog ref={ref} title="Domains"
    lede={stats.overall.total ? `${stats.overall.percent}% overall · ${stats.overall.correct} of ${stats.overall.total} answers correct across practice and quizzes.` : "Finish a practice session or quiz to see how you’re doing in each domain."}
    footer={stats.overall.total > 0 && <Link className={buttonClass("secondary")} href={progressHref(examId)}>Topics and trends</Link>}>
    <ul className={styles.list}>
      {rows.map(row => <li key={row.id ?? row.title} className={styles.domain}>
        <span className={styles.domainName}>
          {row.id && <span className={styles.code}>{row.id}</span>}
          <span>{capitalize(row.title)}</span>
          {weakest && rows.length > 1 && row === weakest && <span className={styles.tag}>Needs work</span>}
        </span>
        <span className={styles.domainScore}>
          {row.stats ? <><strong>{row.stats.percent}%</strong><small>{row.stats.correct} / {row.stats.total}</small></> : <small>Not started</small>}
        </span>
        <Meter percent={row.stats?.percent ?? null} label={row.stats ? `${row.stats.percent}% correct` : "No answers yet"} />
      </li>)}
    </ul>
  </ProgressDialog>;
}

/** The latest finished sessions, newest first, each linking to its answer review. */
export function RecentSessionsDialog({ ref, attempts, examId, completed }: { ref: Ref<HTMLDialogElement>; attempts: Attempt[]; examId: string; completed: number }) {
  const recent = attempts.toSorted((a, b) => b.finishedAt.localeCompare(a.finishedAt)).slice(0, 10);
  return <ProgressDialog ref={ref} title="Recent sessions"
    lede={recent.length ? `You’ve answered ${completed.toLocaleString()} different ${completed === 1 ? "question" : "questions"}. Open a session to review its answers.` : "Sessions you finish appear here so you can review your answers."}
    footer={attempts.length > recent.length && <Link className={buttonClass("secondary")} href={progressHref(examId)}>All {attempts.length} sessions</Link>}>
    {recent.length > 0 && <ul className={styles.list}>
      {recent.map(attempt => {
        const correct = attempt.outcomes.filter(outcome => outcome.correct).length;
        const total = attempt.outcomes.length;
        const percent = total ? Math.round(correct / total * 100) : 0;
        return <li key={attempt.id}>
          <Link className={styles.session} href={resultsHref(attempt.id)}>
            <span className={styles.sessionText}>
              <strong>{attempt.mode === "quiz" ? "Quiz" : "Practice"}{attempt.timedOut ? " · time ran out" : ""}</strong>
              <small><time dateTime={attempt.finishedAt}>{shortDate(attempt.finishedAt)}, {shortTime(attempt.finishedAt)}</time> · {total} {total === 1 ? "question" : "questions"}</small>
            </span>
            <span className={styles.domainScore}><strong>{percent}%</strong><small>{correct} / {total}</small></span>
            <span className={`chevron ${styles.chevron}`} aria-hidden="true" />
          </Link>
        </li>;
      })}
    </ul>}
  </ProgressDialog>;
}
