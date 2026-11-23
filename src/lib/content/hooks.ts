"use client";

import { useCallback, useEffect, useState } from "react";
import { config } from "@/lib/config";
import { getExamBundle, getQuestionPack } from "./client";
import type { Session } from "@/features/practice/types";
import { sessionPack } from "@/features/practice/selection";

function useResource<T>(key: string | null, load: (signal: AbortSignal) => Promise<T>) {
  const [retry, setRetry] = useState(0);
  const requestKey = key === null ? null : `${key}:${retry}`;
  const [result, setResult] = useState<{ key: string | null; data: T | null; error: Error | null }>({ key: null, data: null, error: null });
  useEffect(() => {
    if (requestKey === null) return;
    const controller = new AbortController();
    void load(controller.signal).then(data => {
      if (!controller.signal.aborted) setResult({ key: requestKey, data, error: null });
    }).catch((error: unknown) => {
      if (!controller.signal.aborted) setResult({ key: requestKey, data: null, error: error instanceof Error ? error : new Error("Content could not be loaded.") });
    });
    return () => controller.abort();
  }, [requestKey, load]);
  const current = result.key === requestKey;
  return { data: current ? result.data : null, error: current ? result.error : null, loading: requestKey !== null && (!current || (!result.data && !result.error)), reload: () => setRetry(value => value + 1) };
}

export function useExamContent(examId: string | null) {
  const load = useCallback((signal: AbortSignal) => getExamBundle(config.manifestUrl, examId, config.contentAdapter, signal), [examId]);
  return useResource(`exam:${examId ?? "default"}`, load);
}

export function useQuestionPack(url: string | null) {
  const load = useCallback((signal: AbortSignal) => getQuestionPack(url!, signal), [url]);
  return useResource(url, load);
}

export function useSessionPack(session: Session | undefined) {
  // Exclude answers and position so automatic saves do not refetch content.
  const descriptor = session ? JSON.stringify({ packUrl: session.packUrl, revision: session.revision, exam: { id: session.exam.id }, questionIds: session.questionIds, generatedQuestions: session.generatedQuestions }) : null;
  const load = useCallback(async (signal: AbortSignal) => {
    const reference: Parameters<typeof sessionPack>[0] = JSON.parse(descriptor!);
    const fullyGenerated = reference.questionIds.every(id => reference.generatedQuestions?.some(question => question.id === id));
    return sessionPack(reference, fullyGenerated ? undefined : await getQuestionPack(reference.packUrl, signal));
  }, [descriptor]);
  return useResource(descriptor, load);
}
