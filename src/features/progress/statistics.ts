import type { Attempt, Mode } from "@/features/practice/types";
import { githubQuestionMetadata } from "@/lib/content/github-metadata";

export type ScorePoint = { attemptId: string; finishedAt: string; correct: number; total: number; percent: number };
export type StatSeries = {
  key: string;
  title: string;
  code?: string;
  correct: number;
  total: number;
  percent: number | null;
  points: ScorePoint[];
};
export type DomainStats = StatSeries & { topics: StatSeries[] };

function series(key: string, title: string, code?: string): StatSeries {
  return { key, title, code, correct: 0, total: 0, percent: null, points: [] };
}

function addAnswer(target: StatSeries, attempt: Attempt, correct: boolean) {
  target.total++;
  if (correct) target.correct++;
  target.percent = Math.round(target.correct / target.total * 100);
  let point = target.points.at(-1);
  if (point?.attemptId !== attempt.id) {
    point = { attemptId: attempt.id, finishedAt: attempt.finishedAt, correct: 0, total: 0, percent: 0 };
    target.points.push(point);
  }
  point.total++;
  if (correct) point.correct++;
  point.percent = Math.round(point.correct / point.total * 100);
}

function compareGroups(a: StatSeries, b: StatSeries) {
  if (!a.code && b.code) return 1;
  if (a.code && !b.code) return -1;
  return (a.code ?? a.title).localeCompare(b.code ?? b.title, undefined, { numeric: true });
}

/** Leave `mode` out to combine practice and quizzes. */
export function summarizeProgress(attempts: readonly Attempt[], examId: string, mode?: Mode) {
  const overall = series("all", "All domains & topics");
  const domains = new Map<string, DomainStats>();
  const topics = new Map<string, StatSeries>();
  const ordered = attempts.filter(attempt => attempt.exam.id === examId && (!mode || attempt.mode === mode))
    .toSorted((a, b) => a.finishedAt.localeCompare(b.finishedAt) || a.id.localeCompare(b.id));

  for (const attempt of ordered) {
    for (const outcome of attempt.outcomes) {
      const metadata = outcome.domain ?? (attempt.exam.id === "network-plus-n10-009" ? githubQuestionMetadata(outcome.questionId)?.domain : undefined);
      const domainKey = JSON.stringify(["domain", metadata?.id ?? null]);
      let domain = domains.get(domainKey);
      if (!domain) {
        domain = { ...series(domainKey, metadata?.title ?? "Uncategorized", metadata?.id), topics: [] };
        domains.set(domainKey, domain);
      }
      // Use the most recent saved label without changing historical scores.
      domain.title = metadata?.title ?? "Uncategorized";
      const topicKey = JSON.stringify(["topic", metadata?.id ?? null, outcome.objectiveId]);
      let topic = topics.get(topicKey);
      if (!topic) {
        topic = series(topicKey, outcome.objectiveTitle, outcome.objectiveId);
        topics.set(topicKey, topic);
        domain.topics.push(topic);
      }
      topic.title = outcome.objectiveTitle;
      for (const target of [overall, domain, topic]) addAnswer(target, attempt, outcome.correct);
    }
  }

  return {
    overall,
    domains: Array.from(domains.values()).sort(compareGroups).map(domain => ({ ...domain, topics: domain.topics.sort(compareGroups) })),
  };
}
