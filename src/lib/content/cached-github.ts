import { z } from "zod";
import { config } from "../config";
import { ContentError, contentUrl, fetchContent } from "./http";
import { githubExam, githubPackRevision, githubPackUrl, githubRepositoryUrl } from "./github";
import { ExamSchema, QuestionPackSchema } from "./schema";
import type { ExamBundle, LoadedPack } from "./types";

function endpoint(revision?: string) {
  const base = contentUrl(config.contentApiUrl, typeof window === "undefined" ? undefined : window.location.href).replace(/\/$/, "");
  return `${base}/${githubExam.id}${revision ? `/${revision}` : ""}`;
}

function parsePack(data: unknown, revision?: string): LoadedPack {
  const result = QuestionPackSchema.safeParse(data);
  if (!result.success || result.data.examId !== githubExam.id || !/^[a-f0-9]{40}$/.test(result.data.revision) || (revision && result.data.revision !== revision)) {
    throw new ContentError("format", "The cached question pack does not match this certification or revision.");
  }
  return { ...result.data, sourceUrl: githubPackUrl(result.data.revision) };
}

export async function getCachedGithubPack(revision: string, signal?: AbortSignal): Promise<LoadedPack> {
  return parsePack(await fetchContent(endpoint(revision), signal), revision);
}

export async function getCachedGithubBundle(source: string, examId: string | null, signal?: AbortSignal): Promise<ExamBundle> {
  if (source.replace(/\/$/, "") !== githubRepositoryUrl) throw new ContentError("configuration", "Configure the public Open-Certification-Training/network-plus repository URL.");
  if (examId && examId !== githubExam.id) throw new ContentError("not-found", "This certification could not be found.");
  const result = z.object({ exam: ExamSchema, pack: QuestionPackSchema }).safeParse(await fetchContent(endpoint(), signal));
  if (!result.success || result.data.exam.id !== githubExam.id || githubPackRevision(result.data.exam.packUrl) !== result.data.pack.revision) {
    throw new ContentError("format", "The cached certification contains unsupported or inconsistent content.");
  }
  return { exam: result.data.exam, pack: parsePack(result.data.pack) };
}
