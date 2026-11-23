"use client";

import { AppShell } from "@/components/app-shell";
import { buttonClass } from "@/components/ui/button";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return <AppShell>
    <section className="panel state-panel" role="alert">
      <h1>Something went wrong.</h1>
      <p className="subtitle">Please try loading this page again.</p>
      <div className="actions"><button className={buttonClass("primary")} onClick={reset}>Try again</button></div>
    </section>
  </AppShell>;
}
