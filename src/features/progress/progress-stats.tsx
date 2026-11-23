"use client";

import Link from "next/link";
import { useState } from "react";
import type { Attempt, Mode } from "@/features/practice/types";
import { resultsHref } from "@/lib/routes";
import { shortDate, shortTime } from "./format";
import { ScoreChart } from "./score-chart";
import { summarizeProgress, type StatSeries } from "./statistics";
import styles from "./progress-stats.module.css";

function groupLabel(group: StatSeries) {
  return group.code ? `${group.code} ${group.title}` : group.title;
}

function Accuracy({ group }: { group: StatSeries }) {
  return <span className={styles.accuracy}>
    <span>{group.percent}%</span>
    <span className={styles.bar} aria-hidden="true"><span style={{ width: `${group.percent}%` }} /></span>
  </span>;
}

export function ProgressStats({ attempts, examId }: { attempts: Attempt[]; examId: string }) {
  const [chosenMode, setMode] = useState<Mode | null>(null);
  const [scope, setScope] = useState("all");
  const mode = chosenMode ?? (attempts.some(attempt => attempt.mode === "quiz") ? "quiz" : "practice");
  const stats = summarizeProgress(attempts, examId, mode);
  const groups = [stats.overall, ...stats.domains.flatMap(domain => [domain, ...domain.topics])];
  const selected = groups.find(group => group.key === scope) ?? stats.overall;
  const modeLabel = mode === "quiz" ? "Quiz" : "Practice";
  const overall = stats.overall;

  return <div className={styles.stats} data-mode={mode}>
    <section className="panel" aria-labelledby="trend-heading">
      <div className={styles.heading}>
        <h2 id="trend-heading">Accuracy over time</h2>
        <div className="segmented" role="group" aria-label="Statistics mode">
          {(["quiz", "practice"] as const).map(value => <button type="button" className="segmented-item" key={value} aria-pressed={mode === value} onClick={() => { setMode(value); setScope("all"); }}>{value === "quiz" ? "Quiz" : "Practice"}</button>)}
        </div>
      </div>

      {!overall.total ? <p className={styles.emptyMode} role="status">No completed {mode === "quiz" ? "quizzes" : "practice sessions"} yet.</p> : <>
        <p className={styles.overview} aria-live="polite" aria-atomic="true">
          <strong>{overall.percent}%</strong>
          <span>Overall accuracy<small>{overall.correct} of {overall.total} correct · {overall.points.length} {overall.points.length === 1 ? "session" : "sessions"}</small></span>
        </p>
        <label className={styles.selectLabel} htmlFor="trend-scope">Chart scope
          <span className={`select ${styles.scope}`}><select id="trend-scope" value={selected.key} onChange={event => setScope(event.target.value)}>
            <option value="all">All domains &amp; topics</option>
            <optgroup label="Domains">{stats.domains.map(domain => <option key={domain.key} value={domain.key}>{groupLabel(domain)}</option>)}</optgroup>
            {stats.domains.map(domain => <optgroup key={domain.key} label={`${groupLabel(domain)} · Topics`}>{domain.topics.map(topic => <option key={topic.key} value={topic.key}>{groupLabel(topic)}</option>)}</optgroup>)}
          </select></span>
        </label>
        <ScoreChart points={selected.points} label={`${modeLabel} accuracy over time · ${groupLabel(selected)}`} />
        <details className={styles.history}>
          <summary className={styles.disclosureSummary}><span>Session history <span className={styles.total}>({selected.points.length})</span></span><span className="chevron" aria-hidden="true" /></summary>
          <table className={styles.historyTable}>
            <caption className="sr-only">{modeLabel} results for {groupLabel(selected)}</caption>
            <thead><tr><th scope="col">Date</th><th scope="col">Correct / answered</th><th scope="col">Accuracy</th></tr></thead>
            <tbody>{selected.points.toReversed().map(point => <tr key={point.attemptId}>
              <th scope="row"><Link href={resultsHref(point.attemptId)} aria-label={`View ${modeLabel.toLowerCase()} results from ${shortDate(point.finishedAt)} at ${shortTime(point.finishedAt)}`}><time dateTime={point.finishedAt}>{shortDate(point.finishedAt)}</time></Link><small>{shortTime(point.finishedAt)}</small></th>
              <td>{point.correct} / {point.total}</td><td>{point.percent}%</td>
            </tr>)}</tbody>
          </table>
        </details>
      </>}
    </section>

    {overall.total > 0 && <section className="panel" aria-labelledby="breakdown-heading">
      <div className={styles.heading}><h2 id="breakdown-heading">Domains &amp; topics</h2><span className={styles.columnLabel}>Correct / answered</span></div>
      {stats.domains.map(domain => <details key={domain.key} className={styles.domain}>
        <summary>
          <span className={styles.name}>{domain.code && <span className={styles.code}>{domain.code}</span>}{domain.title}</span>
          <span className={styles.count}>{domain.correct} / {domain.total}</span>
          <Accuracy group={domain} />
          <span className="chevron" aria-hidden="true" />
        </summary>
        <table className={styles.topics}>
          <caption className="sr-only">Topics in {domain.title}</caption>
          <thead className="sr-only"><tr><th scope="col">Topic</th><th scope="col">Correct / answered</th><th scope="col">Accuracy</th></tr></thead>
          <tbody>{domain.topics.map(topic => <tr key={topic.key}>
            <th scope="row"><span className={styles.code}>{topic.code}</span>{topic.title}</th>
            <td className={styles.count}>{topic.correct} / {topic.total}</td>
            <td><Accuracy group={topic} /></td>
          </tr>)}</tbody>
        </table>
      </details>)}
      <p className={styles.footnote}>Counts include repeat answers across completed sessions.</p>
    </section>}
  </div>;
}
