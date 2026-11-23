export const config = {
  manifestUrl: process.env.NEXT_PUBLIC_CONTENT_MANIFEST_URL ?? "",
  contentAdapter: process.env.NEXT_PUBLIC_CONTENT_ADAPTER ?? "preview-v1",
  preview: process.env.NEXT_PUBLIC_SAMPLE_CONTENT === "true",
  generationUrl: process.env.NEXT_PUBLIC_GENERATION_URL ?? "/api/generation",
  contentApiUrl: process.env.NEXT_PUBLIC_CONTENT_API_URL ?? "/api/content",
  accountUrl: process.env.NEXT_PUBLIC_ACCOUNT_URL ?? "/api/account",
};
