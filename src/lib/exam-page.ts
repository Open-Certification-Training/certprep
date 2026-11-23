import { notFound } from "next/navigation";
import { findExamRoute, type ExamRouteParams } from "./routes";

export type ExamPageProps = { params: Promise<ExamRouteParams> };

export async function resolveExamRoute(params: ExamPageProps["params"]) {
  const route = findExamRoute(await params);
  if (!route) notFound();
  return route;
}
