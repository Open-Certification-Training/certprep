import type { ReactNode } from "react";
import { examRoutes } from "@/lib/routes";
import { resolveExamRoute, type ExamPageProps } from "@/lib/exam-page";

export const dynamicParams = false;

export function generateStaticParams() {
  return examRoutes.map(({ certification, examCode }) => ({ certification, examCode }));
}

export default async function ExamLayout({ children, params }: ExamPageProps & { children: ReactNode }) {
  await resolveExamRoute(params);
  return children;
}
