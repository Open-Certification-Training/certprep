import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { resolve, extname, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";

const root = fileURLToPath(new URL("../", import.meta.url));
const appPort = Number(process.env.PREVIEW_PORT ?? 3000);
const contentPort = Number(process.env.PREVIEW_CONTENT_PORT ?? 4101);
const appUrl = `http://127.0.0.1:${appPort}`;
const contentUrl = `http://127.0.0.1:${contentPort}`;
const accountPort = Number(process.env.PREVIEW_ACCOUNT_PORT ?? 4103);
// Passkeys need a domain RP ID, so previews use localhost (not 127.0.0.1) for the app and account API.
const previewOrigin = `http://localhost:${appPort}`;
const accountUrl = `http://localhost:${accountPort}/api/account`;
const staticMode = process.argv.includes("--static");
const fixtureFiles = new Map([
  ["/catalog.json", "catalog.json"],
  ["/network-plus-preview-v1.json", "network-plus-preview-v1.json"],
]);

function listen(server, port) {
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, "127.0.0.1", resolve);
  });
}

const contentServer = createServer(async (request, response) => {
  const allowed = new Set([appUrl, `http://localhost:${appPort}`]);
  if (allowed.has(request.headers.origin)) response.setHeader("Access-Control-Allow-Origin", request.headers.origin);
  response.setHeader("Vary", "Origin");
  response.setHeader("Access-Control-Allow-Methods", "GET, HEAD, OPTIONS");
  response.setHeader("Access-Control-Allow-Headers", "Accept");
  response.setHeader("Cache-Control", "no-store");
  if (request.method === "OPTIONS") { response.writeHead(204); response.end(); return; }
  if (!["GET", "HEAD"].includes(request.method)) { response.writeHead(405); response.end(); return; }
  const name = fixtureFiles.get(new URL(request.url, contentUrl).pathname);
  if (!name) { response.writeHead(404); response.end("Not found"); return; }
  try {
    const data = await readFile(resolve(root, "tests/fixtures", name));
    response.setHeader("Content-Type", "application/json; charset=utf-8");
    response.end(request.method === "HEAD" ? undefined : data);
  } catch { response.writeHead(500); response.end("Sample content is unavailable"); }
});

let child;
let accountServer;
let staticServer;
let stopping = false;
function stop(code = 0) {
  if (stopping) return;
  stopping = true;
  child?.kill("SIGTERM");
  accountServer?.kill("SIGTERM");
  contentServer.close();
  staticServer?.close();
  setTimeout(() => process.exit(code), 500).unref();
}
process.once("SIGINT", () => stop());
process.once("SIGTERM", () => stop());

try {
  await listen(contentServer, contentPort);
  console.log(`Sample distribution: ${contentUrl}/catalog.json`);
  // Local account API backed by a gitignored development database; no Ollama key is passed.
  accountServer = spawn(process.execPath, ["--import", "tsx", resolve(root, "server/generation/index.ts")], {
    cwd: root,
    stdio: "inherit",
    env: {
      PATH: process.env.PATH, HOME: process.env.HOME,
      GENERATION_PORT: String(accountPort), GENERATION_HOST: "127.0.0.1",
      GENERATION_ALLOWED_ORIGINS: `${previewOrigin},${appUrl}`,
      WEBAUTHN_ORIGIN: previewOrigin, WEBAUTHN_RP_ID: "localhost",
      ACCOUNTS_DB_PATH: resolve(root, ".data/accounts.dev.sqlite"),
      ANALYTICS_DB_PATH: resolve(root, ".data/analytics.dev.sqlite"),
    },
  });
  accountServer.once("error", error => { console.error(error.message); stop(1); });
  console.log(`Account API: ${accountUrl} (open the app at ${previewOrigin})`);
  if (staticMode) {
    const directory = resolve(root, "out");
    await stat(resolve(directory, "index.html"));
    const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".ico": "image/x-icon", ".txt": "text/plain", ".woff2": "font/woff2" };
    staticServer = createServer(async (request, response) => {
      try {
        const pathname = decodeURIComponent(new URL(request.url, appUrl).pathname);
        let path = resolve(directory, `.${pathname}`);
        if (path !== directory && !path.startsWith(directory + sep)) throw new Error("Invalid path");
        if ((await stat(path)).isDirectory()) path = resolve(path, "index.html");
        const data = await readFile(path);
        response.setHeader("Content-Type", types[extname(path)] ?? "application/octet-stream");
        response.setHeader("Cache-Control", "no-store");
        response.end(request.method === "HEAD" ? undefined : data);
      } catch { response.writeHead(404); response.end("Not found"); }
    });
    await listen(staticServer, appPort);
    console.log(`Static preview: ${appUrl}`);
  } else {
    child = spawn(process.execPath, [resolve(root, "node_modules/next/dist/bin/next"), "dev", "--hostname", "127.0.0.1", "--port", String(appPort)], {
      cwd: root,
      stdio: "inherit",
      env: {
        ...process.env,
        NEXT_PUBLIC_CONTENT_MANIFEST_URL: `${contentUrl}/catalog.json`,
        NEXT_PUBLIC_CONTENT_ADAPTER: "preview-v1",
        NEXT_PUBLIC_SAMPLE_CONTENT: "true",
        NEXT_PUBLIC_ACCOUNT_URL: accountUrl,
        NEXT_TELEMETRY_DISABLED: "1",
      },
    });
    child.once("error", error => { console.error(error.message); stop(1); });
    child.once("exit", code => stop(code ?? 0));
  }
} catch (error) {
  console.error(`Preview could not start: ${error.message}`);
  stop(1);
}
