"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { ScorePoint } from "./statistics";
import { shortDate, shortTime } from "./format";
import styles from "./progress-stats.module.css";

export function ScoreChart({ points, label }: { points: ScorePoint[]; label: string }) {
  const container = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const titleId = useId();
  useEffect(() => {
    const observer = new ResizeObserver(entries => setWidth(entries[0].contentRect.width));
    if (container.current) observer.observe(container.current);
    return () => observer.disconnect();
  }, []);

  if (!points.length) return <div ref={container}><p className={styles.footnote}>No completed sessions in this area yet.</p></div>;
  if (points.length === 1) {
    const point = points[0];
    return <div ref={container} className={`callout ${styles.single}`}>
      <p><strong>{point.percent}%</strong> on <time dateTime={point.finishedAt}>{shortDate(point.finishedAt)}</time></p>
      <p>Complete another session in this area to see a trend.</p>
    </div>;
  }

  const height = 182, left = 43, right = 10, top = 12, bottom = 35;
  const earliest = Date.parse(points[0].finishedAt), latest = Date.parse(points.at(-1)!.finishedAt);
  const min = earliest === latest ? earliest - 60_000 : earliest;
  const max = earliest === latest ? latest + 60_000 : latest;
  const x = (time: number) => left + (time - min) / (max - min) * (width - left - right);
  const y = (percent: number) => top + (1 - percent / 100) * (height - top - bottom);
  const sameDay = new Date(min).toDateString() === new Date(max).toDateString();
  const tickLabel = (time: number) => sameDay
    ? new Date(time).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit", second: max - min < 120_000 ? "2-digit" : undefined })
    : shortDate(new Date(time).toISOString());
  const pathPoints = points.map(point => `${x(Date.parse(point.finishedAt))},${y(point.percent)}`).join(" ");
  const ticks = width < 400 || max - min < 86_400_000 ? [min, max] : [min, (min + max) / 2, max];

  return <div ref={container} className={styles.chart}>
    {width > left + right && <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-labelledby={titleId}>
      <title id={titleId}>{label}. Each point is the accuracy in one completed session. Exact scores and dates appear in the session history below.</title>
      <polygon className={styles.chartArea} points={`${x(earliest)},${y(0)} ${pathPoints} ${x(latest)},${y(0)}`} />
      {[0, 50, 100].map(value => <g key={value}><line className={styles.grid} x1={left} x2={width - right} y1={y(value)} y2={y(value)} /><text x={left - 9} y={y(value) + 4} textAnchor="end">{value}%</text></g>)}
      <polyline className={styles.chartLine} points={pathPoints} />
      <g className={styles.points}>{points.map(point => <circle key={point.attemptId} cx={x(Date.parse(point.finishedAt))} cy={y(point.percent)} r={4}><title>{shortDate(point.finishedAt)}, {shortTime(point.finishedAt)} · {point.percent}% ({point.correct}/{point.total})</title></circle>)}</g>
      {ticks.map((tick, index) => <text key={tick} x={x(tick)} y={height - 12} textAnchor={index === 0 ? "start" : index === ticks.length - 1 ? "end" : "middle"}>{tickLabel(tick)}</text>)}
    </svg>}
  </div>;
}
