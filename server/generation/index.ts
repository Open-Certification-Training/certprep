import { createServer } from "node:http";
import { createGenerationHandler } from "./http";
import { createRepositoryCache } from "../content/cache";
import { createContentHandler } from "../content/http";
import { analyticsConfig, createAnalytics } from "../analytics/store";
import { trackRequest } from "../analytics/http";
import { runAnalyticsCli } from "../analytics/cli";
import { accountsConfig, createAccountStore } from "../accounts/store";
import { createAccountHandler } from "../accounts/http";

if (process.argv[2] === "analytics") {
  runAnalyticsCli(process.argv.slice(3));
} else {
  const model = process.env.OLLAMA_MODEL ?? "gemma4:31b";
  if (!/^gemma4(?::[a-z0-9-]+)?$/.test(model)) throw new Error("OLLAMA_MODEL must select a Gemma 4 model.");
  const port = Number(process.env.GENERATION_PORT ?? 4102);
  const maxPerHour = Number(process.env.GENERATION_MAX_PER_HOUR ?? 30);
  if (!Number.isInteger(port) || port < 1 || port > 65535 || !Number.isInteger(maxPerHour) || maxPerHour < 1) throw new Error("Invalid generation service configuration.");
  const origins = (process.env.GENERATION_ALLOWED_ORIGINS ?? "https://app.certprep.org").split(",").map(value => value.trim()).filter(Boolean);
  const analytics = createAnalytics({ ...analyticsConfig(), secrets: [process.env.OLLAMA_API_KEY ?? ""] });
  const content = createRepositoryCache({ analytics });
  const handleContent = createContentHandler(content, origins);
  const handleGeneration = createGenerationHandler({
    apiKey: process.env.OLLAMA_API_KEY ?? "", model, maxPerHour,
    origins, loadPack: content.getPack, analytics,
  });
  const accounts = createAccountStore(accountsConfig());
  const webauthnOrigins = (process.env.WEBAUTHN_ORIGIN ?? origins[0]).split(",").map(value => value.trim()).filter(Boolean);
  const handleAccount = createAccountHandler({
    store: accounts, origins, webauthnOrigins, analytics,
    rpID: process.env.WEBAUTHN_RP_ID ?? new URL(webauthnOrigins[0]).hostname,
    // Browsers only keep Secure cookies on HTTPS; local previews run over plain HTTP.
    secureCookies: webauthnOrigins.every(origin => origin.startsWith("https://")),
  });
  const server = createServer((req, res) => {
    trackRequest(req, res, analytics);
    return req.url?.startsWith("/api/content/") ? handleContent(req, res)
      : req.url?.startsWith("/api/account/") ? handleAccount(req, res) : handleGeneration(req, res);
  });
  server.requestTimeout = 190_000;
  server.headersTimeout = 10_000;
  server.listen(port, process.env.GENERATION_HOST ?? "127.0.0.1", () => console.log(`Content and generation service listening on port ${port}; generation ${process.env.OLLAMA_API_KEY ? "configured" : "needs an API key"}.`));
  server.once("close", () => { analytics.close(); accounts.close(); });
  for (const signal of ["SIGTERM", "SIGINT"] as const) process.once(signal, () => {
    server.close();
    // Let in-flight jobs finish within the deployment's termination grace period.
    setTimeout(() => { analytics.close(); accounts.close(); process.exit(0); }, 190_000).unref();
  });
}
