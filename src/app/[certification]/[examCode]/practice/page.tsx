import { QuestionView } from "@/features/practice/components/question-view";
import { resolveExamRoute, type ExamPageProps } from "@/lib/exam-page";
import { practiceHref } from "@/lib/routes";

export async function generateMetadata({ params }: ExamPageProps) {
  const exam = await resolveExamRoute(params);
  return { title: `${exam.title} practice`, alternates: { canonical: `https://app.certprep.org${practiceHref(exam.id)}` } };
}

export default async function Page({ params }: ExamPageProps) {
  const exam = await resolveExamRoute(params);
  return <QuestionView examId={exam.id} />;
}
