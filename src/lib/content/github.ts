import { z } from "zod";
import { ContentError, fetchContent } from "./http";
import { DifficultySchema, QuestionPackSchema } from "./schema";
import type { LoadedPack } from "./types";
import { githubQuestionMetadata } from "./github-metadata";

const repository = "Open-Certification-Training/network-plus";
const api = `https://api.github.com/repos/${repository}`;
export const githubRepositoryUrl = `https://github.com/${repository}`;
export const githubExam = { id: "network-plus-n10-009", title: "Network+", provider: "CompTIA", code: "N10-009" };
const sha = z.string().regex(/^[a-f0-9]{40}$/);
const text = z.string().trim().min(1);
const indexes = z.union([z.number().int().nonnegative(), z.array(z.number().int().nonnegative()).min(1)]);
const SourceQuestionSchema = z.object({
  id: z.uuid().optional(),
  questionType: z.enum(["multiple-choice", "true-false"]).optional(),
  questionText: text,
  answerOptions: z.array(text).min(2),
  correctAnswers: indexes,
  explanation: text.optional(),
  difficulty: DifficultySchema.optional(),
  tags: z.array(text).optional(),
  secondaryObjectives: z.array(z.string().regex(/^\d+(\.\d+)*$/)).min(1).optional(),
}).strict().superRefine((question, context) => {
  const answers = Array.isArray(question.correctAnswers) ? question.correctAnswers : [question.correctAnswers];
  if (new Set(question.answerOptions).size !== question.answerOptions.length || new Set(answers).size !== answers.length || answers.some(index => index >= question.answerOptions.length)) {
    context.addIssue({ code: "custom", message: "Answer options and correct answer indexes must be valid and unique." });
  }
  if (question.questionType === "true-false" && (question.answerOptions.length !== 2 || answers.length !== 1)) {
    context.addIssue({ code: "custom", message: "True/false questions require two options and one correct answer." });
  }
});
const sourceFile = z.array(SourceQuestionSchema).min(1);
const resourceItems = z.array(z.object({})).min(1);
const learningResource = z.object({
  "@context": z.literal("https://schema.org"),
  "@type": z.literal("LearningResource"),
  hasPart: resourceItems.optional(),
  mentions: resourceItems.optional(),
}).refine(resource => resource.hasPart !== undefined || resource.mentions !== undefined);
const treeSchema = z.object({
  truncated: z.literal(false),
  tree: z.array(z.object({ path: z.string(), type: z.string(), mode: z.string() })),
});

export function githubPackUrl(revision: string) {
  return `${githubRepositoryUrl}/tree/${revision}/N10-009/en`;
}

export async function resolveGithubRevision(signal?: AbortSignal) {
  const commit = z.object({ sha }).safeParse(await fetchContent(`${api}/commits/main`, signal));
  if (!commit.success) throw new ContentError("format", "GitHub did not return a valid content revision.");
  return commit.data.sha;
}

export function githubPackRevision(value: string): string | undefined {
  try {
    const url = new URL(value);
    if (url.origin !== "https://github.com" || url.username || url.password || url.search || url.hash) return;
    return url.pathname.match(/^\/Open-Certification-Training\/network-plus\/tree\/([a-f0-9]{40})\/N10-009\/en\/?$/)?.[1];
  } catch { return; }
}

export type GithubObjectives = Map<string, { title: string; domain: { id: string; title: string } }>;

/** Every objective that has a question file in the tree, by number, so questions can name secondary objectives. */
export function githubObjectives(paths: string[]): GithubObjectives {
  return new Map(paths.flatMap(path => {
    const location = githubQuestionMetadata(path);
    return location ? [[location.objectiveId, { title: location.objectiveTitle, domain: location.domain }] as const] : [];
  }));
}

export function adaptGithubQuestions(path: string, data: unknown, objectives: GithubObjectives = new Map()) {
  const location = githubQuestionMetadata(path);
  const result = sourceFile.safeParse(data);
  if (!location || !result.success) throw new ContentError("format", `Unsupported question data in ${path}.`);
  return result.data.map((question, index) => {
    const correct = Array.isArray(question.correctAnswers) ? question.correctAnswers : [question.correctAnswers];
    return {
      id: question.id ?? `${path}#${index}`,
      ...location,
      kind: correct.length === 1 ? "single-choice" as const : "multiple-choice" as const,
      prompt: question.questionText,
      options: question.answerOptions.map((option, index) => ({ id: `option-${index}`, text: option })),
      correctOptionIds: correct.map(index => `option-${index}`),
      explanation: question.explanation,
      ...(question.difficulty ? { difficulty: question.difficulty } : {}),
      ...secondaryObjectives(question.secondaryObjectives, location.objectiveId, objectives),
    };
  });
}

// Numbers that are the primary objective, repeated, or without a question folder are dropped rather than failing the pack.
function secondaryObjectives(numbers: string[] | undefined, primary: string, objectives: GithubObjectives) {
  const found = [...new Set(numbers)].filter(number => number !== primary).flatMap(number => {
    const objective = objectives.get(number);
    return objective ? [{ id: number, ...objective }] : [];
  });
  return found.length ? { secondaryObjectives: found } : {};
}

export async function getGithubQuestionPack(url: string, signal?: AbortSignal): Promise<LoadedPack> {
  signal?.throwIfAborted();
  const revision = githubPackRevision(url);
  if (!revision) throw new ContentError("configuration", "The GitHub question source must reference an immutable Network+ commit.");
  const sourceUrl = githubPackUrl(revision);
  const tree = treeSchema.safeParse(await fetchContent(`${api}/git/trees/${revision}?recursive=1`, signal));
  if (!tree.success) throw new ContentError("format", "The GitHub question index is incomplete or unsupported.");
  const paths = tree.data.tree.filter(entry => entry.type === "blob" && entry.mode === "100644" && entry.path.endsWith(".json") && githubQuestionMetadata(entry.path)).map(entry => entry.path).sort();
  const objectives = githubObjectives(paths);
  const questions = [];
  // Bound concurrent raw-file requests; only two GitHub API calls discover an exam.
  for (let offset = 0; offset < paths.length; offset += 6) {
    signal?.throwIfAborted();
    const batch = await Promise.all(paths.slice(offset, offset + 6).map(async path => {
      const rawUrl = `https://raw.githubusercontent.com/${repository}/${revision}/${path.split("/").map(encodeURIComponent).join("/")}`;
      const document = await fetchContent(rawUrl, signal);
      if (!Array.isArray(document) && learningResource.safeParse(document).success) return [];
      return adaptGithubQuestions(path, document, objectives);
    }));
    questions.push(...batch.flat());
  }
  signal?.throwIfAborted();
  if (!questions.length) throw new ContentError("empty", "No Network+ questions were found in the published repository.");
  const result = QuestionPackSchema.safeParse({ schemaVersion: 1, examId: githubExam.id, revision, questions });
  if (!result.success) throw new ContentError("format", "The published questions could not be normalized safely.");
  return { ...result.data, sourceUrl };
}
