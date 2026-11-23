import { config } from "../config";
import type { LoadedPack, Question } from "../content/types";
import { duplicatePrompt, GeneratedPackSchema, GenerationRequestSchema, QUESTIONS_PER_TOPIC } from "./schema";

export async function requestQuestions(pack: LoadedPack, domainId: string, existing: Question[], signal?: AbortSignal) {
  const request = GenerationRequestSchema.parse({ examId: pack.examId, revision: pack.revision, domainId, avoidPrompts: existing.filter(question => question.domain?.id === domainId).map(question => question.prompt) });
  const response = await fetch(`${config.generationUrl}/questions`, {
    method: "POST", credentials: "omit", headers: { "Content-Type": "application/json" },
    signal: AbortSignal.any([AbortSignal.timeout(190_000), ...(signal ? [signal] : [])]), body: JSON.stringify(request),
  });
  if (!response.ok) {
    throw new Error(response.status === 429 ? "Generation is busy. Try again later." : "New questions could not be generated. Your saved progress is unchanged.");
  }
  const result = GeneratedPackSchema.parse(await response.json());
  const topics = new Set(pack.questions.filter(question => question.domain?.id === domainId).map(question => question.objectiveId));
  const prompts = [...pack.questions, ...existing].map(question => question.prompt);
  if (result.examId !== pack.examId || result.revision !== pack.revision || result.domain.id !== domainId || result.questions.length !== topics.size * QUESTIONS_PER_TOPIC) throw new Error("The generated batch does not match this domain.");
  for (const question of result.questions) {
    if (!topics.has(question.objectiveId) || duplicatePrompt(question.prompt, prompts)) throw new Error("The generated batch contained an unexpected or repeated question.");
    prompts.push(question.prompt);
  }
  if ([...topics].some(id => result.questions.filter(question => question.objectiveId === id).length !== QUESTIONS_PER_TOPIC)) throw new Error("The generated batch did not cover every topic.");
  return result;
}
