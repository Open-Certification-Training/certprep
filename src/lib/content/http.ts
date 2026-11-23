export class ContentError extends Error {
  constructor(public readonly kind: "configuration" | "network" | "format" | "version" | "not-found" | "empty", message: string) {
    super(message);
    this.name = "ContentError";
  }
}

export function contentUrl(value: string, base?: string): string {
  try {
    const url = new URL(value, base);
    if (!["https:", "http:"].includes(url.protocol) || url.username || url.password) throw new Error();
    return url.href;
  } catch {
    throw new ContentError("configuration", "The content address is not a valid HTTP or HTTPS URL.");
  }
}

export async function fetchContent(url: string, signal?: AbortSignal): Promise<unknown> {
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (signal?.aborted) controller.abort();
  signal?.addEventListener("abort", abort, { once: true });
  const timeout = setTimeout(abort, 15_000);
  try {
    const response = await fetch(contentUrl(url), { signal: controller.signal, credentials: "omit", headers: { Accept: "application/json" } });
    if (!response.ok) throw new ContentError("network", `Content request failed (${response.status}).`);
    try { return await response.json(); }
    catch { throw new ContentError("format", "The content response is not valid JSON."); }
  } catch (error) {
    if (signal?.aborted) throw error;
    if (error instanceof ContentError) throw error;
    throw new ContentError("network", "The content service could not be reached.");
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener("abort", abort);
  }
}

