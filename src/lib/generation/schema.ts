import { z } from "zod";
import { DomainSchema, QuestionSchema } from "../content/schema";

export const QUESTIONS_PER_TOPIC = 2;
export const GenerationRequestSchema = z.object({
  examId: z.literal("network-plus-n10-009"),
  revision: z.string().regex(/^[a-f0-9]{40}$/),
  domainId: z.string().regex(/^\d+\.\d+$/),
  avoidPrompts: z.array(z.string().min(1).max(2000)).max(500).default([]),
}).strict();
export type GenerationRequest = z.infer<typeof GenerationRequestSchema>;

export const GeneratedPackSchema = z.object({
  schemaVersion: z.literal(1), examId: z.string().min(1), revision: z.string().min(1),
  domain: DomainSchema,
  questions: z.array(QuestionSchema).min(1).max(40),
}).superRefine((pack, context) => {
  if (new Set(pack.questions.map(question => question.id)).size !== pack.questions.length || pack.questions.some(question => !question.generation || question.domain?.id !== pack.domain.id)) {
    context.addIssue({ code: "custom", message: "Generated questions must have distinct IDs, provenance, and the expected domain." });
  }
});
export type GeneratedPack = z.infer<typeof GeneratedPackSchema>;

export function normalizedPrompt(value: string) {
  return value.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

export function duplicatePrompt(value: string, existing: readonly string[]) {
  const normalized = normalizedPrompt(value);
  const words = new Set(normalized.split(" "));
  return existing.some(prompt => {
    const other = normalizedPrompt(prompt);
    if (other === normalized) return true;
    const tokens = new Set(other.split(" "));
    if (words.size < 8 || tokens.size < 8) return false;
    const shared = [...words].filter(word => tokens.has(word)).length;
    return shared / (words.size + tokens.size - shared) >= 0.9;
  });
}
