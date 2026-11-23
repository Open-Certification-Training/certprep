import { ProgressView } from "@/features/progress/progress-view";
import { resolveExamRoute, type ExamPageProps } from "@/lib/exam-page";
import { progressHref } from "@/lib/routes";

export async function generateMetadata({ params }: ExamPageProps) {
  const exam = await resolveExamRoute(params);
  return { title: `${exam.title} progress`, alternates: { canonical: `https://app.certprep.org${progressHref(exam.id)}` } };
}

export default async function Page({ params }: ExamPageProps) {
  const exam = await resolveExamRoute(params);
  return <ProgressView examId={exam.id} />;
}
