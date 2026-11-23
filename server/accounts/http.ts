import type { IncomingMessage, ServerResponse } from "node:http";
import { randomUUID } from "node:crypto";
import * as simpleWebAuthn from "@simplewebauthn/server";
import { z } from "zod";
import {
  DeleteAccountSchema, FlowSchema, PasskeyRegisterOptionsSchema, PasswordChangeSchema, PasswordSigninSchema,
  PasswordSignupSchema, RecoverySigninSchema, type AccountUser, type PasskeySummary,
} from "../../src/lib/account/schema";
import { SyncedProfileSchema, newerProfile, type SyncedProfile } from "../../src/lib/storage/profile";
import { SavedProgressSchema } from "../../src/lib/storage/progress";
import { mergeProgress } from "../../src/lib/storage/sync";
import { safeAnalytics, type Analytics } from "../analytics/store";
import type { AccountAction, AnalyticsEvent } from "../analytics/schema";
import { formatRecoveryCode, hashSecret, newFlowId, newRecoveryCode, newToken, verifySecret } from "./crypto";
import { MAX_SYNC_BYTES, SESSION_TTL_MS, type AccountStore, type SessionInfo, type UserRow } from "./store";

export type WebAuthnApi = Pick<typeof simpleWebAuthn, "generateRegistrationOptions" | "verifyRegistrationResponse" | "generateAuthenticationOptions" | "verifyAuthenticationResponse">;
export type AccountOptions = {
  store: AccountStore;
  /** Browser origins allowed to call the API with credentials. */
  origins: string[];
  rpID: string;
  rpName?: string;
  /** Origins accepted inside WebAuthn client data; defaults to `origins`. */
  webauthnOrigins?: string[];
  secureCookies: boolean;
  now?: () => number;
  webauthn?: WebAuthnApi;
  analytics?: Analytics;
};

class AccountError extends Error {
  constructor(readonly status: number, message: string, readonly outcome: "failed" | "rate_limited" | "conflict" = "failed") { super(message); }
}
const GENERIC_SIGNIN = "That email and password don't match an account.";
const FLOW_TTL_MS = 5 * 60_000;

type Flow = { kind: "register"; challenge: string; expires: number; userId?: string; email?: string; userHandle: string }
  | { kind: "authenticate"; challenge: string; expires: number };

/** Small fixed-window counter; the service runs as a single replica. */
function createLimiter(now: () => number) {
  const windows = new Map<string, { count: number; reset: number }>();
  return {
    blocked(key: string, limit: number) { const entry = windows.get(key); return Boolean(entry && entry.reset > now() && entry.count >= limit); },
    hit(key: string, windowMs: number) {
      const at = now();
      if (windows.size > 10_000) for (const [k, v] of windows) if (v.reset <= at) windows.delete(k);
      const entry = windows.get(key);
      if (!entry || entry.reset <= at) windows.set(key, { count: 1, reset: at + windowMs });
      else entry.count++;
    },
    clear(key: string) { windows.delete(key); },
  };
}

export function clientAddress(req: IncomingMessage) {
  // Caddy replaces untrusted X-Forwarded-For values; Nginx appends the gateway address.
  const forwarded = String(req.headers["x-forwarded-for"] ?? "").split(",")[0]?.trim();
  return forwarded || req.socket.remoteAddress || "unknown";
}

export function createAccountHandler(options: AccountOptions) {
  const { store } = options;
  const now = options.now ?? Date.now;
  const webauthn = options.webauthn ?? simpleWebAuthn;
  const analytics = safeAnalytics(options.analytics);
  const webauthnOrigins = options.webauthnOrigins ?? options.origins;
  const cookieName = options.secureCookies ? "__Host-certprep_session" : "certprep_session";
  const limiter = createLimiter(now);
  const flows = new Map<string, Flow>();

  const startFlow = (flow: Flow) => {
    const at = now();
    for (const [id, item] of flows) if (item.expires <= at) flows.delete(id);
    if (flows.size >= 2000) throw new AccountError(429, "Too many sign-in attempts are in progress. Try again shortly.", "rate_limited");
    const id = newFlowId();
    flows.set(id, flow);
    return id;
  };
  const takeFlow = <K extends Flow["kind"]>(id: string, kind: K): Extract<Flow, { kind: K }> => {
    const flow = flows.get(id);
    flows.delete(id);
    if (!flow || flow.kind !== kind || flow.expires <= now()) throw new AccountError(400, "This passkey request expired. Try again.");
    return flow as Extract<Flow, { kind: K }>;
  };

  const summary = (user: UserRow, recovering = false): AccountUser =>
    ({ email: user.email, hasPassword: user.passwordHash !== null, passkeyCount: store.passkeys(user.id).length, recovering });

  function cookie(token: string | null) {
    const secure = options.secureCookies ? "; Secure" : "";
    return token === null
      ? `${cookieName}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure}`
      : `${cookieName}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_TTL_MS / 1000}${secure}`;
  }
  function readToken(req: IncomingMessage) {
    for (const part of String(req.headers.cookie ?? "").split(";")) {
      const [name, ...rest] = part.trim().split("=");
      if (name === cookieName) { const value = rest.join("="); return /^[A-Za-z0-9_-]{43}$/.test(value) ? value : null; }
    }
    return null;
  }
  function signIn(res: ServerResponse, user: UserRow, recovering = false) {
    const token = newToken();
    store.createSession(user.id, token, recovering);
    res.setHeader("Set-Cookie", cookie(token));
  }

  async function readJson<T extends z.ZodType>(req: IncomingMessage, schema: T, limit = 64 * 1024): Promise<z.infer<T>> {
    if (req.headers["content-type"]?.split(";")[0].trim() !== "application/json") throw new AccountError(415, "Send a JSON request.");
    let size = 0;
    const chunks: Buffer[] = [];
    for await (const chunk of req) {
      size += chunk.length;
      if (size > limit) throw new AccountError(413, "The request is too large.");
      chunks.push(Buffer.from(chunk));
    }
    let value: unknown;
    try { value = JSON.parse(Buffer.concat(chunks).toString("utf8") || "null"); }
    catch { throw new AccountError(400, "Send a valid JSON request."); }
    const parsed = schema.safeParse(value);
    if (!parsed.success) throw new AccountError(400, parsed.error.issues[0]?.message ?? "Check the details and try again.");
    return parsed.data;
  }

  const limitKeys = (req: IncomingMessage, email?: string) => [`ip:${clientAddress(req)}`, ...(email ? [`email:${email}`] : [])];
  function guardAttempts(keys: string[], limits: [number, number]) {
    if (keys.some((key, index) => limiter.blocked(key, index === 0 ? limits[0] : limits[1])))
      throw new AccountError(429, "Too many attempts. Wait 15 minutes and try again.", "rate_limited");
  }
  const failAttempts = (keys: string[]) => keys.forEach(key => limiter.hit(key, 15 * 60_000));

  async function newAccountSecrets() {
    const recoveryCode = newRecoveryCode();
    return { recoveryCode, recoveryHash: await hashSecret(recoveryCode) };
  }

  return async (req: IncomingMessage, res: ServerResponse) => {
    const requestId = String(res.getHeader("X-Request-ID") ?? randomUUID());
    const path = new URL(req.url ?? "/", "http://localhost").pathname.replace(/^\/api\/account/, "").replace(/\/$/, "") || "/";
    const method = req.method ?? "GET";
    let action: AccountAction | undefined;
    const record = (outcome: Extract<AnalyticsEvent, { kind: "account" }>["outcome"]) => { if (action) analytics.record({ kind: "account", requestId, action, outcome }); };
    const send = (status: number, data: unknown) => {
      if (res.destroyed) return;
      res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" });
      res.end(status === 204 ? undefined : JSON.stringify(data));
    };

    const origin = req.headers.origin;
    const allowed = origin !== undefined && options.origins.includes(origin);
    if (allowed) {
      res.setHeader("Access-Control-Allow-Origin", origin);
      res.setHeader("Access-Control-Allow-Credentials", "true");
      res.setHeader("Vary", "Origin");
    }
    if (method === "OPTIONS") {
      if (!allowed) { send(403, { error: "This origin is not allowed." }); return; }
      res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
      res.setHeader("Access-Control-Allow-Headers", "Content-Type");
      res.setHeader("Access-Control-Max-Age", "600");
      send(204, null); return;
    }
    // Same-origin GETs may omit Origin; every state change must name an allowed one.
    if ((origin !== undefined && !allowed) || (method !== "GET" && !allowed)) { send(403, { error: "This origin is not allowed." }); return; }

    try {
      const token = readToken(req);
      const current: (SessionInfo & { renewed: boolean }) | undefined = token ? store.session(token) : undefined;
      if (current?.renewed && token) res.setHeader("Set-Cookie", cookie(token));
      if (token && !current) res.setHeader("Set-Cookie", cookie(null));
      const requireUser = () => { if (!current) throw new AccountError(401, "Sign in to continue."); return current; };
      const route = `${method} ${path}`;

      switch (route) {
        case "GET /session":
          send(200, { user: current ? summary(current.user, current.recovering) : null }); return;

        case "POST /signup/password": {
          action = "signup_password";
          const body = await readJson(req, PasswordSignupSchema);
          const keys = [`signup:${clientAddress(req)}`];
          if (limiter.blocked(keys[0], 10)) throw new AccountError(429, "Too many new accounts from this network. Try again later.", "rate_limited");
          if (store.userByEmail(body.email)) throw new AccountError(409, "An account already uses this email. Sign in instead.", "conflict");
          const [{ recoveryCode, recoveryHash }, passwordHash] = await Promise.all([newAccountSecrets(), hashSecret(body.password)]);
          const user = store.transaction(() => {
            if (store.userByEmail(body.email)) throw new AccountError(409, "An account already uses this email. Sign in instead.", "conflict");
            return store.createUser({ email: body.email, passwordHash, recoveryHash });
          });
          limiter.hit(keys[0], 3_600_000);
          signIn(res, user);
          record("succeeded");
          send(201, { user: summary(user), recoveryCode: formatRecoveryCode(recoveryCode) }); return;
        }

        case "POST /signin/password": {
          action = "signin_password";
          const body = await readJson(req, PasswordSigninSchema);
          const keys = limitKeys(req, body.email);
          guardAttempts(keys, [50, 10]);
          const user = store.userByEmail(body.email);
          if (!(await verifySecret(body.password, user?.passwordHash)) || !user) { failAttempts(keys); throw new AccountError(401, GENERIC_SIGNIN); }
          limiter.clear(keys[1]);
          signIn(res, user);
          record("succeeded");
          send(200, { user: summary(user) }); return;
        }

        case "POST /recovery": {
          action = "recovery";
          const body = await readJson(req, RecoverySigninSchema);
          const keys = limitKeys(req, body.email);
          guardAttempts(keys, [30, 5]);
          const user = store.userByEmail(body.email);
          if (!(await verifySecret(body.code, user?.recoveryHash)) || !user) { failAttempts(keys); throw new AccountError(401, "That email and recovery code don't match an account."); }
          limiter.clear(keys[1]);
          // Codes are single use: replace it before returning.
          const { recoveryCode, recoveryHash } = await newAccountSecrets();
          store.setRecovery(user.id, recoveryHash);
          signIn(res, user, true);
          record("succeeded");
          send(200, { user: summary(user, true), recoveryCode: formatRecoveryCode(recoveryCode) }); return;
        }

        case "POST /passkey/register/options": {
          action = "passkey_register";
          const body = await readJson(req, PasskeyRegisterOptionsSchema);
          let user: UserRow | undefined;
          if (current) {
            user = current.user;
          } else {
            if (!body.email) throw new AccountError(400, "Enter your email address.");
            if (limiter.blocked(`signup:${clientAddress(req)}`, 10)) throw new AccountError(429, "Too many new accounts from this network. Try again later.", "rate_limited");
            if (store.userByEmail(body.email)) throw new AccountError(409, "An account already uses this email. Sign in instead.", "conflict");
          }
          const email = user?.email ?? body.email!;
          const userHandle = user?.userHandle ?? newFlowId().slice(0, 22);
          const optionsJson = await webauthn.generateRegistrationOptions({
            rpName: options.rpName ?? "Certprep", rpID: options.rpID, userName: email, userDisplayName: email,
            userID: Buffer.from(userHandle, "base64url"), attestationType: "none", timeout: FLOW_TTL_MS,
            excludeCredentials: user ? store.passkeys(user.id).map(passkey => ({ id: passkey.id, transports: passkey.transports })) : [],
            authenticatorSelection: { residentKey: "required", userVerification: "preferred" },
          });
          const flow: Flow = { kind: "register", challenge: optionsJson.challenge, expires: now() + FLOW_TTL_MS, userHandle, ...(user ? { userId: user.id } : { email }) };
          send(200, { flowId: startFlow(flow), options: optionsJson }); return;
        }

        case "POST /passkey/register/verify": {
          action = "passkey_register";
          const body = await readJson(req, FlowSchema);
          const flow = takeFlow(body.flowId, "register");
          if (flow.userId && flow.userId !== current?.user.id) throw new AccountError(401, "Sign in to continue.");
          const verification = await webauthn.verifyRegistrationResponse({
            response: body.response as unknown as Parameters<WebAuthnApi["verifyRegistrationResponse"]>[0]["response"],
            expectedChallenge: flow.challenge, expectedOrigin: webauthnOrigins, expectedRPID: options.rpID, requireUserVerification: false,
          }).catch(() => ({ verified: false as const }));
          if (!verification.verified) throw new AccountError(400, "The passkey couldn't be verified. Try again.");
          const { credential, credentialDeviceType } = verification.registrationInfo;
          if (store.passkey(credential.id)) throw new AccountError(409, "This passkey is already registered.", "conflict");
          let created: { user: UserRow; recoveryCode: string } | undefined;
          if (flow.userId) {
            store.addPasskey({ id: credential.id, userId: flow.userId, publicKey: credential.publicKey, counter: credential.counter, transports: credential.transports ?? [], deviceType: credentialDeviceType });
            if (current?.recovering) store.endRecovery(current.tokenHash);
          } else {
            const { recoveryCode, recoveryHash } = await newAccountSecrets();
            const user = store.transaction(() => {
              if (store.userByEmail(flow.email!)) throw new AccountError(409, "An account already uses this email. Sign in instead.", "conflict");
              const user = store.createUser({ email: flow.email!, passwordHash: null, recoveryHash, userHandle: flow.userHandle });
              store.addPasskey({ id: credential.id, userId: user.id, publicKey: credential.publicKey, counter: credential.counter, transports: credential.transports ?? [], deviceType: credentialDeviceType });
              return user;
            });
            limiter.hit(`signup:${clientAddress(req)}`, 3_600_000);
            signIn(res, user);
            created = { user, recoveryCode: formatRecoveryCode(recoveryCode) };
          }
          record("succeeded");
          const user = created?.user ?? store.userById(flow.userId!)!;
          send(created ? 201 : 200, { user: summary(user), ...(created ? { recoveryCode: created.recoveryCode } : {}) }); return;
        }

        case "POST /passkey/signin/options": {
          action = "passkey_signin";
          guardAttempts(limitKeys(req), [100, 0]);
          const optionsJson = await webauthn.generateAuthenticationOptions({ rpID: options.rpID, userVerification: "preferred", timeout: FLOW_TTL_MS });
          send(200, { flowId: startFlow({ kind: "authenticate", challenge: optionsJson.challenge, expires: now() + FLOW_TTL_MS }), options: optionsJson }); return;
        }

        case "POST /passkey/signin/verify": {
          action = "passkey_signin";
          const body = await readJson(req, FlowSchema);
          const keys = limitKeys(req);
          guardAttempts(keys, [100, 0]);
          const flow = takeFlow(body.flowId, "authenticate");
          const passkey = typeof body.response.id === "string" ? store.passkey(body.response.id) : undefined;
          const verification = passkey && await webauthn.verifyAuthenticationResponse({
            response: body.response as unknown as Parameters<WebAuthnApi["verifyAuthenticationResponse"]>[0]["response"],
            expectedChallenge: flow.challenge, expectedOrigin: webauthnOrigins, expectedRPID: options.rpID, requireUserVerification: false,
            credential: { id: passkey.id, publicKey: passkey.publicKey, counter: passkey.counter, transports: passkey.transports },
          }).catch(() => undefined);
          if (!passkey || !verification?.verified) { failAttempts(keys); throw new AccountError(401, "That passkey isn't registered here. Try another sign-in method."); }
          store.usePasskey(passkey.id, verification.authenticationInfo.newCounter);
          const user = store.userById(passkey.userId)!;
          signIn(res, user);
          record("succeeded");
          send(200, { user: summary(user) }); return;
        }

        case "GET /passkeys": {
          const session = requireUser();
          send(200, { passkeys: store.passkeys(session.user.id).map((passkey): PasskeySummary => ({
            id: passkey.id, deviceType: passkey.deviceType,
            createdAt: new Date(passkey.createdAt).toISOString(), lastUsedAt: passkey.lastUsedAt === null ? null : new Date(passkey.lastUsedAt).toISOString(),
          })) }); return;
        }

        case "PUT /password": {
          action = "password_change";
          const session = requireUser();
          const body = await readJson(req, PasswordChangeSchema);
          if (session.user.passwordHash && !session.recovering) {
            const keys = [`password:${session.user.id}`];
            guardAttempts(keys, [10, 0]);
            if (!body.currentPassword || !(await verifySecret(body.currentPassword, session.user.passwordHash))) { failAttempts(keys); throw new AccountError(401, "Your current password is incorrect."); }
          }
          store.setPassword(session.user.id, await hashSecret(body.newPassword));
          store.endRecovery(session.tokenHash);
          store.deleteOtherSessions(session.user.id, session.tokenHash);
          record("succeeded");
          send(200, { user: summary(store.userById(session.user.id)!) }); return;
        }

        case "POST /recovery-code": {
          action = "recovery_rotate";
          const session = requireUser();
          const { recoveryCode, recoveryHash } = await newAccountSecrets();
          store.setRecovery(session.user.id, recoveryHash);
          record("succeeded");
          send(200, { recoveryCode: formatRecoveryCode(recoveryCode) }); return;
        }

        case "POST /signout":
          action = "signout";
          if (current) store.deleteSession(current.tokenHash);
          res.setHeader("Set-Cookie", cookie(null));
          record("succeeded");
          send(200, { user: null }); return;

        case "GET /profile": {
          const session = requireUser();
          const stored = SyncedProfileSchema.safeParse(store.profile(session.user.id));
          send(200, { profile: stored.success ? stored.data : null }); return;
        }
        case "PUT /profile": {
          action = "profile_sync";
          const session = requireUser();
          const { profile } = await readJson(req, z.object({ profile: SyncedProfileSchema }));
          const stored = SyncedProfileSchema.safeParse(store.profile(session.user.id));
          const next: SyncedProfile = stored.success ? newerProfile(profile, stored.data) : profile;
          if (!stored.success || next !== stored.data) store.saveProfile(session.user.id, next);
          record("succeeded");
          send(200, { profile: next }); return;
        }

        case "GET /progress": {
          const session = requireUser();
          const stored = SavedProgressSchema.safeParse(store.progress(session.user.id));
          send(200, { progress: stored.success ? stored.data : null }); return;
        }
        case "PUT /progress": {
          action = "progress_sync";
          const session = requireUser();
          const { progress } = await readJson(req, z.object({ progress: SavedProgressSchema }), MAX_SYNC_BYTES + 64 * 1024);
          const stored = SavedProgressSchema.safeParse(store.progress(session.user.id));
          const merged = stored.success ? mergeProgress(stored.data, progress) : progress;
          try { store.saveProgress(session.user.id, merged); }
          catch (error) { if (error instanceof RangeError) throw new AccountError(413, "Your saved progress is too large to synchronize."); throw error; }
          record("succeeded");
          send(200, { progress: merged }); return;
        }

        case "DELETE /passkeys": {
          action = "passkey_delete";
          const session = requireUser();
          const { id } = await readJson(req, z.object({ id: z.string().min(1).max(1024) }));
          const user = store.userById(session.user.id)!;
          const remaining = store.passkeys(user.id).filter(passkey => passkey.id !== id).length;
          if (!user.passwordHash && remaining === 0) throw new AccountError(409, "Add a password or another passkey before removing your only sign-in method.", "conflict");
          if (!store.deletePasskey(user.id, id)) throw new AccountError(404, "That passkey was not found.");
          record("succeeded");
          send(200, { user: summary(store.userById(user.id)!, session.recovering) }); return;
        }

        case "DELETE /account": {
          action = "delete_account";
          const session = requireUser();
          await readJson(req, DeleteAccountSchema);
          store.deleteUser(session.user.id);
          res.setHeader("Set-Cookie", cookie(null));
          record("succeeded");
          send(200, { user: null }); return;
        }

        default:
          send(404, { error: "Not found." });
      }
    } catch (error) {
      if (error instanceof AccountError) { record(error.outcome); send(error.status, { error: error.message }); return; }
      record("failed");
      console.error("Account request failed", error instanceof Error ? error.name : "unknown");
      send(503, { error: "Accounts are unavailable right now. Your progress is still saved in this browser." });
    }
  };
}
