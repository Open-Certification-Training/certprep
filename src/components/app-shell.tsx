"use client";

import type { ReactNode } from "react";
import type { ExamIdentity } from "@/lib/content/types";
import { examRoutes } from "@/lib/routes";
import { useProgress } from "@/features/progress/progress-provider";
import { LogoMark } from "./brand/logo";
import { SettingsButton, SettingsProvider } from "./settings";

const buildId = process.env.NEXT_PUBLIC_BUILD_ID || "dev";

/** `fill` stretches the page to the full screen height so a view can pin controls to the bottom. */
export function AppShell({ exam, examId, wide, fill, children }: { exam?: ExamIdentity; examId?: string; wide?: boolean; fill?: boolean; children: ReactNode }) {
  const { snapshot } = useProgress();
  const fallbackTitle = examRoutes.find(route => route.id === examId)?.title;
  return <SettingsProvider>
    <a className="skip-link" href="#main">Skip to content</a>
    <div className="dev-banner" role="status">
      <div className="container container-wide dev-banner-inner">
        <svg className="dev-banner-icon" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9.6 2.4a3.2 3.2 0 0 0-3.9 4.1L2.3 9.9a1.4 1.4 0 0 0 2 2l3.4-3.4a3.2 3.2 0 0 0 4.1-3.9L10 6.4 8.2 5.8 7.6 4z" /></svg>
        <p className="dev-banner-text"><strong>Under development.</strong> Bugs and broken features may exist!</p>
        <span className="dev-banner-build" title="Release / container build">Build <code>{buildId}</code></span>
      </div>
    </div>
    <header className="site-header">
      <div className="container container-wide masthead-inner">
        <a className="wordmark" href="https://certprep.org/" aria-label="Open Certification Training home">
          <LogoMark size={26} variant="mono" />
          Certprep
        </a>
        {(exam || fallbackTitle) && <span className="exam-identity">{exam ? <>{exam.title} <span className="exam-code">{exam.code}</span></> : fallbackTitle}</span>}
        <SettingsButton />
      </div>
    </header>
    <main id="main" className={["container", wide && "container-wide", fill && "fill"].filter(Boolean).join(" ")}>
      {snapshot.warning && <aside className="callout callout-notice storage-notice" role="status">{snapshot.warning}</aside>}
      {children}
    </main>
    <footer className="site-footer">
      <p className="container container-wide">
        Made by the Open Certification Training project. <a href="https://github.com/Open-Certification-Training" rel="noopener">View it on GitHub<svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4.5 2.5h5v5M9.5 2.5 3 9" /></svg></a>
      </p>
    </footer>
  </SettingsProvider>;
}
