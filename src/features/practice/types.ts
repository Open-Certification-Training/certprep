import { z } from "zod";
import { DomainSchema, ExamIdentitySchema, QuestionSchema } from "@/lib/content/schema";

const nonempty = z.string().min(1);
const date = z.iso.datetime();
export const ModeSchema = z.enum(["practice", "quiz"]);
export type Mode = z.infer<typeof ModeSchema>;

const SessionBase = z.object({
  id: nonempty, exam: ExamIdentitySchema, mode: ModeSchema,
  packUrl: z.url().refine(url => /^https?:\/\//.test(url)), revision: nonempty,
  createdAt: date, updatedAt: date,
  questionIds: z.array(nonempty).min(1),
  optionOrder: z.record(nonempty, z.array(nonempty).min(2)),
  responses: z.record(nonempty, z.array(nonempty)),
  checkedQuestionIds: z.array(nonempty),
  currentIndex: z.number().int().nonnegative(),
  generatedQuestions: z.array(QuestionSchema).max(40).optional(),
  /** Quiz only: the session ends this many minutes after createdAt, answered or not. */
  timeLimitMinutes: z.number().int().min(1).max(240).optional(),
});

function validSession(session: z.infer<typeof SessionBase>) {
  const ids = new Set(session.questionIds);
  return ids.size === session.questionIds.length && session.currentIndex < ids.size &&
    session.questionIds.every(id => session.optionOrder[id] && new Set(session.optionOrder[id]).size === session.optionOrder[id].length) &&
    Object.keys(session.responses).every(id => ids.has(id) && new Set(session.responses[id]).size === session.responses[id].length && session.responses[id].every(option => session.optionOrder[id].includes(option))) &&
    session.checkedQuestionIds.every(id => ids.has(id) && (session.responses[id]?.length ?? 0) > 0) &&
    (session.generatedQuestions === undefined || (new Set(session.generatedQuestions.map(question => question.id)).size === session.generatedQuestions.length && session.generatedQuestions.every(question => question.generation && ids.has(question.id))));
}

export const SessionSchema = SessionBase.refine(validSession, "The saved question order or responses are invalid.");
export type Session = z.infer<typeof SessionSchema>;

export const AttemptSchema = SessionBase.extend({
  finishedAt: date,
  outcomes: z.array(z.object({ questionId: nonempty, objectiveId: nonempty, objectiveTitle: nonempty, domain: DomainSchema.optional(), correct: z.boolean() })),
  /** The time limit ran out; unanswered questions count as incorrect. */
  timedOut: z.literal(true).optional(),
}).refine(validSession).refine(attempt =>
  attempt.outcomes.length === attempt.questionIds.length &&
  new Set(attempt.outcomes.map(outcome => outcome.questionId)).size === attempt.questionIds.length &&
  attempt.outcomes.every(outcome => attempt.questionIds.includes(outcome.questionId)) &&
  (attempt.timedOut === true || attempt.questionIds.every(id => (attempt.responses[id]?.length ?? 0) > 0)), "The saved result is incomplete.");
export type Attempt = z.infer<typeof AttemptSchema>;
