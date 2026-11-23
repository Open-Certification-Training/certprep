"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useExamContent } from "@/lib/content/hooks";
import type { Question } from "@/lib/content/types";
import { requestQuestions } from "@/lib/generation/client";
import { useGenerationLibrary } from "@/lib/generation/hooks";
import { practiceHref } from "@/lib/routes";
import { useProgress } from "@/features/progress/progress-provider";
import { createSession } from "./engine";
import { prepareSessionQuestions } from "./prepare-session";
import { inDomain } from "./selection";
import type { Mode } from "./types";

/**
 * Loads an exam's content and starts a session from it: picks unseen questions (generating more when
 * the bank runs out), saves the session, and opens the question view. Shared by the home screen and session setup.
 */
export function useSessionStarter(examId: string) {
  const router = useRouter();
  const resource = useExamContent(examId);
  const { snapshot, store } = useProgress();
  const library = useGenerationLibrary();
  const [busy, setBusy] = useState<Mode | null>(null);
  const [error, setError] = useState<string | null>(null);
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => pending.current?.abort(), []);

  const bundle = resource.data;
  const ready = Boolean(bundle && snapshot.ready && library.ready);
  const extra = bundle ? Array.from(new Map(library.packs.filter(pack => pack.examId === bundle.exam.id && pack.revision === bundle.pack.revision).flatMap(pack => pack.questions).map(question => [question.id, question])).values()) : [];
  const active = bundle ? snapshot.data.sessions[bundle.exam.id] : undefined;

  /** `review` repeats already-answered questions instead of picking new ones. `count` caps the number of questions (default 10); `timeLimitMinutes` applies to quizzes. */
  async function start(mode: Mode, { domainId, review = false, count, timeLimitMinutes }: { domainId?: string; review?: boolean; count?: number; timeLimitMinutes?: number } = {}) {
    if (!bundle || pending.current) return;
    const controller = new AbortController(); pending.current = controller;
    setBusy(mode); setError(null);
    try {
      const questions: Question[] = review
        ? [...bundle.pack.questions, ...extra].filter(question => inDomain(question, domainId))
        : await prepareSessionQuestions(bundle.pack, snapshot.data, extra, domainId, async nextDomain => {
          const result = await requestQuestions(bundle.pack, nextDomain, extra, controller.signal);
          controller.signal.throwIfAborted();
          library.save(result);
          return result.questions;
        });
      if (controller.signal.aborted) return;
      if (!questions.length) throw new Error("There are no new questions in this selection.");
      store.saveActiveSession(createSession(bundle.exam, { ...bundle.pack, questions }, mode, { count, timeLimitMinutes }));
      router.push(practiceHref(bundle.exam.id));
    } catch (error) {
      if (!controller.signal.aborted) setError(error instanceof Error ? error.message : "This session could not be started. Try again later.");
    } finally { pending.current = null; if (!controller.signal.aborted) setBusy(null); }
  }

  return { resource, bundle, ready, library, extra, active, busy, error, setError, start };
}
