import { z } from "zod";

const id = z.string().trim().min(1).max(200);
export const DomainSchema = z.object({ id, title: z.string().min(1) });
export const DifficultySchema = z.enum(["easy", "medium", "hard"]);
export const ExamIdentitySchema = z.object({
  id, title: z.string().min(1), provider: z.string().min(1), code: z.string().min(1),
});
export const ExamSchema = ExamIdentitySchema.extend({ packUrl: z.string().min(1) });

// This is the explicitly provisional preview adapter, not a production publishing contract.
export const CatalogSchema = z.object({
  schemaVersion: z.literal(1),
  exams: z.array(ExamSchema),
}).refine(data => new Set(data.exams.map(exam => exam.id)).size === data.exams.length, {
  message: "Certification identifiers must be unique.",
});

export const QuestionSchema = z.object({
  id, objectiveId: id, objectiveTitle: z.string().min(1),
  domain: DomainSchema.optional(),
  // Other objectives the question also assesses. Practice includes the question in their domains; results count it under objectiveId only.
  secondaryObjectives: z.array(z.object({ id, title: z.string().min(1), domain: DomainSchema.optional() })).min(1).optional(),
  difficulty: DifficultySchema.optional(),
  generation: z.object({ provider: z.literal("ollama"), model: z.string().min(1), createdAt: z.iso.datetime(), promptVersion: z.number().int().positive().optional() }).optional(),
  kind: z.enum(["single-choice", "multiple-choice"]),
  prompt: z.string().min(1),
  options: z.array(z.object({ id, text: z.string().min(1) })).min(2),
  correctOptionIds: z.array(id).min(1),
  // Older cached packs used a placeholder for missing explanations.
  explanation: z.string().trim().optional().transform(value => value === "An explanation has not been provided for this question." ? undefined : value || undefined),
}).superRefine((question, context) => {
  const options = new Set(question.options.map(option => option.id));
  if (options.size !== question.options.length) context.addIssue({ code: "custom", message: "Answer identifiers must be unique." });
  if (new Set(question.correctOptionIds).size !== question.correctOptionIds.length || question.correctOptionIds.some(answer => !options.has(answer))) {
    context.addIssue({ code: "custom", message: "Correct answers must reference distinct options." });
  }
  if (question.kind === "single-choice" && question.correctOptionIds.length !== 1) context.addIssue({ code: "custom", message: "Single-choice questions require exactly one correct answer." });
  if (question.generation && !question.explanation) context.addIssue({ code: "custom", message: "Generated questions require an explanation." });
});

export const QuestionPackSchema = z.object({
  schemaVersion: z.literal(1), examId: id, revision: id,
  questions: z.array(QuestionSchema).min(1),
}).superRefine((pack, context) => {
  if (new Set(pack.questions.map(question => question.id)).size !== pack.questions.length) context.addIssue({ code: "custom", message: "Question identifiers must be unique." });
  const objectives = new Map<string, string>();
  for (const question of pack.questions) {
    const title = objectives.get(question.objectiveId);
    if (title && title !== question.objectiveTitle) context.addIssue({ code: "custom", message: "An objective must have one consistent title." });
    objectives.set(question.objectiveId, question.objectiveTitle);
  }
});
