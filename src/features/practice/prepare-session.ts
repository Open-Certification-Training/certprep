import type { LoadedPack, Question } from "@/lib/content/types";
import { unseenQuestions } from "./selection";

export async function prepareSessionQuestions(
  pack: LoadedPack,
  history: Parameters<typeof unseenQuestions>[1],
  extras: Question[],
  domainId: string | undefined,
  generate: (domainId: string) => Promise<Question[]>,
) {
  const unused = unseenQuestions(pack, history, extras, domainId);
  if (unused.length) return unused;

  const domains = [...new Set(pack.questions.flatMap(question => question.domain ? [question.domain.id] : []))];
  if (domainId && !domains.includes(domainId)) throw new Error("This domain is unavailable.");
  // Replenish one domain per start, keeping all-domain sessions to one bounded request.
  const nextDomain = domainId ?? domains[Math.floor(Math.random() * domains.length)];
  if (!nextDomain) throw new Error("No new questions are available. You can review answered questions.");
  return generate(nextDomain);
}
