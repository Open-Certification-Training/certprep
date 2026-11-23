// Source paths also identify questions in older saved attempts. Keep this parser
// independent of fetching so those attempts can be grouped entirely offline.
export function githubQuestionMetadata(path: string) {
  const match = /^N10-009\/en\/(\d+\.\d+)-([^/]+)\/(\d+\.\d+)-([^/]+)\/[^/]+\.json(?:#\d+)?$/.exec(path);
  if (!match) return undefined;
  return {
    domain: { id: match[1], title: match[2].replaceAll("-", " ") },
    objectiveId: match[3],
    objectiveTitle: match[4].replaceAll("-", " "),
  };
}
