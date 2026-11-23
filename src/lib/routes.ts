// Public URL metadata only. Catalog entries and question packs stay external.
export const examRoutes = [
  { id: "network-plus-n10-009", certification: "network-plus", examCode: "n10-009", title: "CompTIA Network+ N10-009" },
] as const;

export type ExamRouteParams = { certification: string; examCode: string };
export type ExamSection = "" | "practice" | "progress";

export function findExamRoute({ certification, examCode }: ExamRouteParams) {
  return examRoutes.find(route => route.certification === certification && route.examCode === examCode);
}

export function canonicalExamHref(examId: string | null | undefined, section: ExamSection = "") {
  const route = examRoutes.find(route => route.id === examId);
  return route ? `/${route.certification}/${route.examCode}/${section ? `${section}/` : ""}` : undefined;
}

function examHref(exam: string = examRoutes[0].id, section: ExamSection = "") {
  const href = canonicalExamHref(exam, section);
  if (!href) throw new Error(`No public route is registered for exam ${exam}.`);
  return href;
}

/** The dashboard, where learners start sessions. Its exam comes from the saved profile. */
export function homeHref() { return "/"; }
export function practiceHref(exam: string) { return examHref(exam, "practice"); }
export function progressHref(exam?: string) { return examHref(exam, "progress"); }
export function resultsHref(attempt: string) { return `/results/?attempt=${encodeURIComponent(attempt)}`; }
