"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { LoadingState } from "@/components/ui/page-states";
import { useAccount } from "@/features/account/account-provider";
import { homeHref } from "@/lib/routes";

/** Old exam addresses open the dashboard with that exam selected. */
export function ExamRedirect({ examId }: { examId: string }) {
  const router = useRouter();
  const { profile, profileStore } = useAccount();
  useEffect(() => {
    if (!profile.ready) return;
    if (profile.profile && profile.profile.examId !== examId) profileStore.update({ examId });
    router.replace(homeHref());
  }, [profile.ready, profile.profile, profileStore, examId, router]);
  return <AppShell><LoadingState message="Opening your dashboard…" /></AppShell>;
}
