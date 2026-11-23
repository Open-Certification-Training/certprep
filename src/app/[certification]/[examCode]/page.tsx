import { ExamRedirect } from "@/features/home/exam-redirect";
import { resolveExamRoute, type ExamPageProps } from "@/lib/exam-page";

export async function generateMetadata({ params }: ExamPageProps) {
  const exam = await resolveExamRoute(params);
  // The dashboard at the root replaces this page; the address only redirects there.
  return { title: exam.title, robots: { index: false }, alternates: { canonical: "https://app.certprep.org/" } };
}

export default async function Page({ params }: ExamPageProps) {
  const exam = await resolveExamRoute(params);
  return <ExamRedirect examId={exam.id} />;
}
