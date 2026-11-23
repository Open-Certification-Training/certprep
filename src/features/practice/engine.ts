import type { ExamIdentity, LoadedPack, Question } from "@/lib/content/types";
import type { Attempt, Mode, Session } from "./types";

export function shuffled<T>(items: readonly T[], random: () => number = Math.random): T[] {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index--) {
    const target = Math.floor(random() * (index + 1));
    [result[index], result[target]] = [result[target], result[index]];
  }
  return result;
}

export function isCorrect(question: Question, answers: readonly string[]): boolean {
  return answers.length === question.correctOptionIds.length && new Set(answers).size === answers.length && answers.every(answer => question.correctOptionIds.includes(answer));
}

export function createSession(exam: ExamIdentity, pack: LoadedPack, mode: Mode, options: { id?: string; now?: string; count?: number; timeLimitMinutes?: number; random?: () => number } = {}): Session {
  if (pack.examId !== exam.id || !pack.questions.length) throw new Error("This question pack does not match the certification.");
  const now = options.now ?? new Date().toISOString();
  const count = Math.max(1, Math.min(options.count ?? 10, pack.questions.length));
  const selected = shuffled(pack.questions, options.random).slice(0, count);
  return {
    id: options.id ?? crypto.randomUUID(), exam: { id: exam.id, title: exam.title, provider: exam.provider, code: exam.code }, mode,
    packUrl: pack.sourceUrl, revision: pack.revision, createdAt: now, updatedAt: now,
    questionIds: selected.map(question => question.id),
    ...(selected.some(question => question.generation) ? { generatedQuestions: selected.filter(question => question.generation) } : {}),
    optionOrder: Object.fromEntries(selected.map(question => [question.id, shuffled(question.options.map(option => option.id), options.random)])),
    responses: {}, checkedQuestionIds: [], currentIndex: 0,
    ...(mode === "quiz" && options.timeLimitMinutes ? { timeLimitMinutes: options.timeLimitMinutes } : {}),
  };
}

export function ensureSessionPack(session: Session, pack: LoadedPack): void {
  if (pack.examId !== session.exam.id || pack.revision !== session.revision) throw new Error("The saved version of these questions is no longer available.");
  for (const id of session.questionIds) {
    const question = pack.questions.find(item => item.id === id);
    const order = session.optionOrder[id];
    if (!question || !order || order.length !== question.options.length || new Set(order).size !== order.length || order.some(option => !question.options.some(item => item.id === option))) throw new Error("The saved question order does not match this content version.");
    const answers = session.responses[id] ?? [];
    if (answers.some(option => !order.includes(option)) || (question.kind === "single-choice" && answers.length > 1)) throw new Error("A saved answer does not match this content version.");
  }
}

export function answerQuestion(session: Session, pack: LoadedPack, questionId: string, answers: string[], now = new Date().toISOString()): Session {
  ensureSessionPack(session, pack);
  const question = pack.questions.find(item => item.id === questionId);
  if (!question || !session.questionIds.includes(questionId)) throw new Error("This question is not part of the current session.");
  if (session.mode === "practice" && session.checkedQuestionIds.includes(questionId)) return session;
  if (new Set(answers).size !== answers.length || answers.some(answer => !session.optionOrder[questionId].includes(answer)) || (question.kind === "single-choice" && answers.length > 1)) throw new Error("Choose a valid answer.");
  return { ...session, responses: { ...session.responses, [questionId]: answers }, updatedAt: now };
}

export function checkQuestion(session: Session, questionId: string, now = new Date().toISOString()): Session {
  if (session.mode !== "practice" || !session.questionIds.includes(questionId) || !session.responses[questionId]?.length) throw new Error("Choose an answer before checking it.");
  return { ...session, checkedQuestionIds: [...new Set([...session.checkedQuestionIds, questionId])], updatedAt: now };
}

/** When the session's time limit has passed, in epoch milliseconds; null if untimed. */
export function sessionDeadline(session: Pick<Session, "createdAt" | "timeLimitMinutes">): number | null {
  return session.timeLimitMinutes ? Date.parse(session.createdAt) + session.timeLimitMinutes * 60_000 : null;
}

/** `timedOut` ends a timed quiz early: unanswered questions are scored as incorrect. */
export function completeSession(session: Session, pack: LoadedPack, now = new Date().toISOString(), { timedOut = false } = {}): Attempt {
  ensureSessionPack(session, pack);
  if (timedOut && sessionDeadline(session) === null) throw new Error("Only a timed quiz can run out of time.");
  if (!timedOut && session.questionIds.some(id => !session.responses[id]?.length || (session.mode === "practice" && !session.checkedQuestionIds.includes(id)))) throw new Error("Answer every question before completing this session.");
  return {
    ...session, updatedAt: now, finishedAt: now, ...(timedOut ? { timedOut: true as const } : {}),
    outcomes: session.questionIds.map(id => {
      const question = pack.questions.find(item => item.id === id)!;
      return { questionId: id, objectiveId: question.objectiveId, objectiveTitle: question.objectiveTitle, ...(question.domain ? { domain: question.domain } : {}), correct: isCorrect(question, session.responses[id] ?? []) };
    }),
  };
}

export function score(attempt: Attempt) {
  const correct = attempt.outcomes.filter(outcome => outcome.correct).length;
  return { correct, total: attempt.outcomes.length, percent: Math.round(correct / attempt.outcomes.length * 100) };
}
