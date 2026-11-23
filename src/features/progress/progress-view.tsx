"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { LoadingState } from "@/components/ui/page-states";
import { buttonClass } from "@/components/ui/button";
import { ModeIcon } from "@/features/practice/components/mode-icon";
import { practiceHref, progressHref, homeHref } from "@/lib/routes";
import { useProgress } from "./progress-provider";
import { ProgressStats } from "./progress-stats";
import styles from "./progress-stats.module.css";

export function ProgressView({ examId }: { examId: string }) {
  const router = useRouter();
  const { snapshot } = useProgress();
  const records = [...snapshot.data.attempts, ...Object.values(snapshot.data.sessions)];
  const exams = Array.from(new Map(records.map(record => [record.exam.id, record.exam])).values());
  const exam = exams.find(exam => exam.id === examId);
  const attempts = snapshot.data.attempts.filter(attempt => attempt.exam.id === examId).toSorted((a,b) => b.finishedAt.localeCompare(a.finishedAt));
  const session = snapshot.data.sessions[examId];
  if (!snapshot.ready) return <AppShell><LoadingState message="Loading your progress…" /></AppShell>;
  return <AppShell exam={exam} examId={examId}>
    <header className={styles.pageHeading}>
      <h1>Your progress</h1>
      {exams.length > 1 && <label className={styles.selectLabel}>Certification
        <span className={`select ${styles.scope}`}><select value={examId} onChange={event => router.push(progressHref(event.target.value))}>{exams.map(exam => <option key={exam.id} value={exam.id}>{exam.title} {exam.code}</option>)}</select></span>
      </label>}
    </header>
    {!attempts.length ? <section className={`panel ${styles.emptyState}`}>
      <span className={styles.emptyIcon}><ModeIcon name="stats" /></span>
      <h2>No completed sessions yet</h2>
      <p>Finish a practice session or quiz to see your accuracy and review your answers.</p>
      <div className="actions">
        {session && <Link className={buttonClass("primary")} href={practiceHref(examId)}>Resume {session.mode === "quiz" ? "quiz" : "practice"}</Link>}
        <Link className={buttonClass(session ? "secondary" : "primary")} href={homeHref()}>Start practicing</Link>
      </div>
    </section> : <>
      <ProgressStats key={examId} attempts={attempts} examId={examId} />
      <div className="actions"><Link className={buttonClass("primary")} href={homeHref()}>Start a session</Link>{session && <Link className={buttonClass("secondary")} href={practiceHref(examId)}>Resume unfinished session</Link>}</div>
    </>}
  </AppShell>;
}
