import type { LoadedPack, Question } from "@/lib/content/types";
import type { Attempt, Session } from "./types";

export type AnsweredQuestion = { examId: string; revision: string; questionId: string };

export function answeredQuestions(session: Session): AnsweredQuestion[] {
  return Object.entries(session.responses).filter(([, answers]) => answers.length > 0)
    .map(([questionId]) => ({ examId: session.exam.id, revision: session.revision, questionId }));
}

export function rememberAnswers(previous: AnsweredQuestion[], session: Session) {
  return Array.from(new Map([...previous, ...answeredQuestions(session)].map(item => [JSON.stringify([item.examId, item.revision, item.questionId]), item])).values());
}

/** Whether practicing the domain includes the question: its own domain, or the domain of one of its secondary objectives. */
export function inDomain(question: Question, domainId: string | undefined) {
  return !domainId || question.domain?.id === domainId || Boolean(question.secondaryObjectives?.some(objective => objective.domain?.id === domainId));
}

export function unseenQuestions(pack: LoadedPack, history: { attempts: Attempt[]; sessions: Record<string, Session>; answered: AnsweredQuestion[] }, extras: Question[] = [], domainId?: string) {
  const seen = new Set([...history.answered, ...[...history.attempts, ...Object.values(history.sessions)].flatMap(answeredQuestions)]
    .filter(item => item.examId === pack.examId && item.revision === pack.revision).map(item => item.questionId));
  return [...pack.questions, ...extras].filter(question => inDomain(question, domainId) && !seen.has(question.id));
}

export function sessionPack(session: Pick<Session, "packUrl" | "revision" | "questionIds" | "generatedQuestions"> & { exam: { id: string } }, original?: LoadedPack): LoadedPack {
  const generated = session.generatedQuestions ?? [];
  if (!original && !session.questionIds.every(id => generated.some(question => question.id === id))) throw new Error("The original question pack is required to resume this session.");
  return { schemaVersion: 1, examId: session.exam.id, revision: session.revision, sourceUrl: session.packUrl, ...original, questions: [...(original?.questions ?? []), ...generated] };
}
