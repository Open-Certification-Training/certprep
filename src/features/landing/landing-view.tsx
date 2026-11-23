"use client";

import type { ReactNode } from "react";
import { buttonClass } from "@/components/ui/button";
import { ModeIcon } from "@/features/practice/components/mode-icon";
import { SampleQuestions } from "./sample-questions";
import styles from "./landing.module.css";

const openIcon = <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
  <path d="m8 8-4 4 4 4M16 8l4 4-4 4M13.5 5l-3 14" />
</svg>;

const features: { icon: ReactNode; title: string; text: string }[] = [
  { icon: <ModeIcon name="practice" />, title: "Practice with instant feedback", text: "See the right answer after every question, with an explanation when the question has one." },
  { icon: <ModeIcon name="quiz" />, title: "Quiz yourself like the real exam", text: "Choose the length, add a time limit, and get your score at the end." },
  { icon: <ModeIcon name="stats" />, title: "Target weak areas", text: "Learns from your results to target your gaps in knowledge in a time-efficent way." },
  { icon: openIcon, title: "Free and open", text: "Questions are community maintained by the Open Certification Training Project. Github link" },
];

/** The first-visit page: what the app does on the left, real questions to try in a phone on the right. Setup starts from Get started. */
export function LandingView({ onStart, onSignIn }: { onStart: () => void; onSignIn: () => void }) {
  return <div className={styles.layout}>
    <div className={styles.pitch}>
      <h1>Free practice questions for your IT certification</h1>
      <p className={styles.lede}>Answer exam-style questions, get instant feedback, and track what to study next.</p>
      <div className={styles.actions}>
        <button type="button" className={buttonClass("primary")} onClick={onStart}>Get started</button>
        <p className={styles.aside}>Already have an account? <button type="button" className={buttonClass("text")} onClick={onSignIn}>Sign in</button></p>
      </div>
      <ul className={styles.features}>
        {features.map(feature => <li key={feature.title}>
          <span className={styles.featureIcon}>{feature.icon}</span>
          <strong>{feature.title}</strong>
          <span className={styles.featureText}>{feature.text}</span>
        </li>)}
      </ul>
    </div>
    <SampleQuestions onStart={onStart} />
  </div>;
}
