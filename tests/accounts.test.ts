import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { createAccountHandler, type WebAuthnApi } from "../server/accounts/http";
import { createAccountStore, SESSION_TTL_MS } from "../server/accounts/store";
import { hashSecret, verifySecret } from "../server/accounts/crypto";
import type { Analytics } from "../server/analytics/store";
import type { AnalyticsEvent } from "../server/analytics/schema";
import { completed } from "./helpers";

const ORIGIN = "https://app.certprep.org";

/** Stub WebAuthn: the real library is exercised in the browser; here we test the account flow around it. */
function fakeWebAuthn(): WebAuthnApi & { calls: string[] } {
  let counter = 0;
  const calls: string[] = [];
  return {
    calls,
    generateRegistrationOptions: async options => { calls.push(`register:${options.userName}`); return { challenge: `reg-${++counter}`, rp: { name: options.rpName, id: options.rpID }, user: { id: "u", name: options.userName, displayName: options.userName }, pubKeyCredParams: [] }; },
    verifyRegistrationResponse: async ({ response, expectedChallenge }) => {
      const body = response as unknown as { id: string; challenge: string };
      if (body.challenge !== expectedChallenge) return { verified: false };
      return { verified: true, registrationInfo: { credential: { id: body.id, publicKey: new Uint8Array([1, 2, 3]), counter: 0, transports: ["internal"] }, credentialDeviceType: "multiDevice" } } as unknown as Awaited<ReturnType<WebAuthnApi["verifyRegistrationResponse"]>>;
    },
    generateAuthenticationOptions: async () => ({ challenge: `auth-${++counter}` }),
    verifyAuthenticationResponse: async ({ response, expectedChallenge, credential }) => {
      const body = response as unknown as { id: string; challenge: string };
      return { verified: body.challenge === expectedChallenge && body.id === credential.id, authenticationInfo: { newCounter: credential.counter + 1 } } as unknown as Awaited<ReturnType<WebAuthnApi["verifyAuthenticationResponse"]>>;
    },
  };
}

async function setup(context: { after: (fn: () => void | Promise<void>) => void }, overrides: { now?: () => number } = {}) {
  const store = createAccountStore({ path: ":memory:", now: overrides.now });
  const events: AnalyticsEvent[] = [];
  const analytics: Analytics = { record: event => events.push(event), batch() {} };
  const webauthn = fakeWebAuthn();
  const handler = createAccountHandler({ store, origins: [ORIGIN], rpID: "app.certprep.org", secureCookies: true, webauthn, analytics, now: overrides.now });
  const server = createServer((req, res) => void handler(req, res));
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  context.after(() => new Promise<void>(resolve => { server.close(() => resolve()); store.close(); }));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/account`;

  /** A browser-like client with its own cookie jar. */
  function client(origin: string | null = ORIGIN, ip = "203.0.113.1") {
    let cookie = "";
    return {
      get cookie() { return cookie; },
      async call(path: string, init: { method?: string; body?: unknown; contentType?: string } = {}) {
        const headers: Record<string, string> = { "X-Forwarded-For": `${ip}, 10.0.0.2` };
        if (origin) headers.Origin = origin;
        if (cookie) headers.Cookie = cookie;
        if (init.body !== undefined) headers["Content-Type"] = init.contentType ?? "application/json";
        const response = await fetch(`${base}${path}`, { method: init.method ?? "GET", headers, body: init.body === undefined ? undefined : JSON.stringify(init.body) });
        const set = response.headers.get("set-cookie");
        if (set) cookie = /Max-Age=0/.test(set) ? "" : set.split(";")[0];
        return { status: response.status, body: await response.json() as Record<string, unknown>, setCookie: set };
      },
    };
  }
  return { store, events, webauthn, client };
}

test("password sign-up issues a secure session cookie and a one-time recovery code", async context => {
  const { client, events } = await setup(context);
  const browser = client();
  const signup = await browser.call("/signup/password", { method: "POST", body: { email: " Sam@Example.com ", password: "correct horse battery" } });
  assert.equal(signup.status, 201);
  assert.match(String(signup.body.recoveryCode), /^[0-9A-Z]{5}(-[0-9A-Z]{5}){3}$/);
  assert.match(signup.setCookie ?? "", /^__Host-certprep_session=[A-Za-z0-9_-]{43}; Path=\/; HttpOnly; SameSite=Lax; Max-Age=\d+; Secure$/);
  assert.deepEqual((await browser.call("/session")).body.user, { email: "sam@example.com", hasPassword: true, passkeyCount: 0, recovering: false });

  const duplicate = await client().call("/signup/password", { method: "POST", body: { email: "sam@example.com", password: "another password" } });
  assert.equal(duplicate.status, 409);
  assert.ok(events.every(event => !JSON.stringify(event).includes("sam@example.com")), "diagnostics never contain emails");
  assert.ok(events.some(event => event.kind === "account" && event.action === "signup_password" && event.outcome === "succeeded"));
});

test("password sign-in uses one generic error and is rate limited per email", async context => {
  const { client } = await setup(context);
  await client().call("/signup/password", { method: "POST", body: { email: "a@example.com", password: "a-long-password" } });
  const wrong = await client().call("/signin/password", { method: "POST", body: { email: "a@example.com", password: "nope" } });
  const unknown = await client().call("/signin/password", { method: "POST", body: { email: "nobody@example.com", password: "nope" } });
  assert.equal(wrong.status, 401); assert.equal(unknown.status, 401);
  assert.equal(wrong.body.error, unknown.body.error);
  const ok = client();
  assert.equal((await ok.call("/signin/password", { method: "POST", body: { email: "A@example.com", password: "a-long-password" } })).status, 200);
  assert.ok(ok.cookie);

  for (let attempt = 0; attempt < 10; attempt++) await client("https://app.certprep.org", `198.51.100.${attempt}`).call("/signin/password", { method: "POST", body: { email: "a@example.com", password: "wrong" } });
  const limited = await client().call("/signin/password", { method: "POST", body: { email: "a@example.com", password: "a-long-password" } });
  assert.equal(limited.status, 429, "the correct password is refused while the email is locked");
});

test("state changes require an allowed origin and a JSON body", async context => {
  const { client } = await setup(context);
  const body = { email: "x@example.com", password: "a-long-password" };
  assert.equal((await client("https://evil.example").call("/signup/password", { method: "POST", body })).status, 403);
  assert.equal((await client(null).call("/signup/password", { method: "POST", body })).status, 403);
  assert.equal((await client().call("/signup/password", { method: "POST", body, contentType: "text/plain" })).status, 415);
  assert.equal((await client("https://evil.example").call("/session")).status, 403);
  assert.equal((await client(null).call("/session")).status, 200, "same-origin GETs may omit Origin");
  assert.equal((await client().call("/signup/password", { method: "POST", body: { email: "x@example.com", password: "short" } })).status, 400);
  assert.equal((await client().call("/profile")).status, 401);
});

test("a recovery code works once, rotates, and allows a new password without the old one", async context => {
  const { client } = await setup(context);
  const signup = await client().call("/signup/password", { method: "POST", body: { email: "r@example.com", password: "original-password" } });
  const code = String(signup.body.recoveryCode);
  const device = client();
  const recovered = await device.call("/recovery", { method: "POST", body: { email: "r@example.com", code: code.toLowerCase() } });
  assert.equal(recovered.status, 200);
  assert.equal((recovered.body.user as { recovering: boolean }).recovering, true);
  assert.notEqual(recovered.body.recoveryCode, code);
  assert.equal((await client().call("/recovery", { method: "POST", body: { email: "r@example.com", code } })).status, 401, "old code is spent");

  const changed = await device.call("/password", { method: "PUT", body: { newPassword: "brand-new-password" } });
  assert.equal(changed.status, 200);
  assert.equal((changed.body.user as { recovering: boolean }).recovering, false);
  assert.equal((await device.call("/password", { method: "PUT", body: { newPassword: "third-password-here" } })).status, 401, "outside recovery the current password is required");
  assert.equal((await client().call("/signin/password", { method: "POST", body: { email: "r@example.com", password: "brand-new-password" } })).status, 200);
});

test("changing a password signs out other sessions; sign-out and expiry end sessions", async context => {
  let now = Date.UTC(2026, 10, 22);
  const { client } = await setup(context, { now: () => now });
  const first = client();
  await first.call("/signup/password", { method: "POST", body: { email: "s@example.com", password: "first-password" } });
  const second = client();
  await second.call("/signin/password", { method: "POST", body: { email: "s@example.com", password: "first-password" } });
  await first.call("/password", { method: "PUT", body: { currentPassword: "first-password", newPassword: "second-password" } });
  assert.equal((await second.call("/session")).body.user, null);
  assert.ok((await first.call("/session")).body.user);

  await first.call("/signout", { method: "POST", body: {} });
  assert.equal((await first.call("/session")).body.user, null);

  const third = client();
  await third.call("/signin/password", { method: "POST", body: { email: "s@example.com", password: "second-password" } });
  now += SESSION_TTL_MS + 1;
  assert.equal((await third.call("/session")).body.user, null);
});

test("passkey sign-up creates an account without a password; the last sign-in method cannot be removed", async context => {
  const { client, store, webauthn } = await setup(context);
  const browser = client();
  const options = await browser.call("/passkey/register/options", { method: "POST", body: { email: "p@example.com" } });
  assert.equal(options.status, 200);
  const challenge = (options.body.options as { challenge: string }).challenge;
  const bad = await browser.call("/passkey/register/verify", { method: "POST", body: { flowId: options.body.flowId, response: { id: "cred-1", challenge: "forged" } } });
  assert.equal(bad.status, 400);
  assert.equal(store.userByEmail("p@example.com"), undefined);

  const again = await browser.call("/passkey/register/options", { method: "POST", body: { email: "p@example.com" } });
  const created = await browser.call("/passkey/register/verify", { method: "POST", body: { flowId: again.body.flowId, response: { id: "cred-1", challenge: (again.body.options as { challenge: string }).challenge } } });
  assert.equal(created.status, 201);
  assert.ok(created.body.recoveryCode);
  assert.deepEqual(created.body.user, { email: "p@example.com", hasPassword: false, passkeyCount: 1, recovering: false });
  assert.notEqual(challenge, (again.body.options as { challenge: string }).challenge);
  assert.deepEqual(webauthn.calls, ["register:p@example.com", "register:p@example.com"]);

  const replay = await browser.call("/passkey/register/verify", { method: "POST", body: { flowId: again.body.flowId, response: { id: "cred-1", challenge: "x" } } });
  assert.equal(replay.status, 400, "flows are single use");

  assert.equal((await browser.call("/passkeys", { method: "DELETE", body: { id: "cred-1" } })).status, 409);

  const signin = client();
  const start = await signin.call("/passkey/signin/options", { method: "POST", body: {} });
  const verified = await signin.call("/passkey/signin/verify", { method: "POST", body: { flowId: start.body.flowId, response: { id: "cred-1", challenge: (start.body.options as { challenge: string }).challenge } } });
  assert.equal(verified.status, 200);
  assert.equal(store.passkey("cred-1")?.counter, 1);
  const unknown = await signin.call("/passkey/signin/options", { method: "POST", body: {} });
  assert.equal((await client().call("/passkey/signin/verify", { method: "POST", body: { flowId: unknown.body.flowId, response: { id: "nope", challenge: "x" } } })).status, 401);
});

test("profile and progress sync merge across devices; account deletion removes server data", async context => {
  const { client, store } = await setup(context);
  const laptop = client();
  await laptop.call("/signup/password", { method: "POST", body: { email: "d@example.com", password: "device-password" } });
  const phone = client();
  await phone.call("/signin/password", { method: "POST", body: { email: "d@example.com", password: "device-password" } });

  const older = { name: "Sam", experience: "new", updatedAt: "2026-11-22T10:00:00.000Z" };
  const newer = { name: "Samantha", experience: "working", updatedAt: "2026-11-22T11:00:00.000Z", examId: "network-plus-n10-009" };
  await phone.call("/profile", { method: "PUT", body: { profile: newer } });
  const stale = await laptop.call("/profile", { method: "PUT", body: { profile: older } });
  assert.equal((stale.body.profile as { name: string }).name, "Samantha", "an older edit does not overwrite a newer one");

  const empty = { version: 1, sessions: {}, attempts: [], answered: [] };
  await laptop.call("/progress", { method: "PUT", body: { progress: { ...empty, attempts: [completed("laptop")] } } });
  const merged = await phone.call("/progress", { method: "PUT", body: { progress: { ...empty, attempts: [completed("phone")] } } });
  assert.deepEqual((merged.body.progress as { attempts: { id: string }[] }).attempts.map(a => a.id).sort(), ["laptop", "phone"]);
  assert.equal(((await laptop.call("/progress")).body.progress as { attempts: unknown[] }).attempts.length, 2);
  assert.equal((await laptop.call("/progress", { method: "PUT", body: { progress: { version: 1, attempts: "bad" } } })).status, 400);

  const user = store.userByEmail("d@example.com")!;
  assert.equal((await laptop.call("/account", { method: "DELETE", body: { confirm: "nope" } })).status, 400);
  assert.equal((await laptop.call("/account", { method: "DELETE", body: { confirm: "delete" } })).status, 200);
  assert.equal(store.userByEmail("d@example.com"), undefined);
  assert.equal(store.progress(user.id), null);
  assert.equal((await phone.call("/session")).body.user, null, "all sessions end with the account");
});

test("secrets are hashed with scrypt and verified in constant time", async () => {
  const hash = await hashSecret("pässwörd");
  assert.match(hash, /^scrypt\$32768\$8\$1\$/);
  assert.equal(await verifySecret("pässwörd", hash), true);
  assert.equal(await verifySecret("password", hash), false);
  assert.equal(await verifySecret("anything", undefined), false);
});
