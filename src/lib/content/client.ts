import { CatalogSchema, QuestionPackSchema } from "./schema";
import type { Catalog, ExamBundle, LoadedPack } from "./types";

import { ContentError, contentUrl, fetchContent } from "./http";
import { githubPackRevision } from "./github";
import { getCachedGithubBundle, getCachedGithubPack } from "./cached-github";
export { ContentError, contentUrl, fetchContent } from "./http";

function requireVersion(data: unknown) {
  if (typeof data === "object" && data !== null && "schemaVersion" in data && data.schemaVersion !== 1) {
    throw new ContentError("version", "This content version is not supported by this application.");
  }
}

export async function getCatalog(manifestUrl: string, signal?: AbortSignal): Promise<Catalog> {
  if (!manifestUrl) throw new ContentError("configuration", "A content distribution has not been configured.");
  const data = await fetchContent(manifestUrl, signal);
  requireVersion(data);
  const result = CatalogSchema.safeParse(data);
  if (!result.success) throw new ContentError("format", "The catalog does not match the configured content adapter.");
  return { ...result.data, exams: result.data.exams.map(exam => ({ ...exam, packUrl: contentUrl(exam.packUrl, manifestUrl) })) };
}

export async function getQuestionPack(url: string, signal?: AbortSignal): Promise<LoadedPack> {
  const revision = githubPackRevision(url);
  if (revision) return getCachedGithubPack(revision, signal);
  const data = await fetchContent(url, signal);
  requireVersion(data);
  const result = QuestionPackSchema.safeParse(data);
  if (!result.success) throw new ContentError("format", "This question pack contains unsupported or incomplete content.");
  return { ...result.data, sourceUrl: contentUrl(url) };
}

export async function getExamBundle(manifestUrl: string, examId: string | null, adapter: string, signal?: AbortSignal): Promise<ExamBundle> {
  if (adapter === "github-network-plus-v1") return getCachedGithubBundle(manifestUrl, examId, signal);
  if (adapter !== "preview-v1") throw new ContentError("configuration", "This content adapter is not configured.");
  const catalog = await getCatalog(manifestUrl, signal);
  if (!catalog.exams.length) throw new ContentError("empty", "No certifications have been published yet.");
  const exam = examId ? catalog.exams.find(item => item.id === examId) : catalog.exams[0];
  if (!exam) throw new ContentError("not-found", "This certification could not be found.");
  const pack = await getQuestionPack(exam.packUrl, signal);
  if (pack.examId !== exam.id) throw new ContentError("format", "The question pack belongs to a different certification.");
  return { exam, pack };
}
