import { browserSupportsWebAuthn, startAuthentication, startRegistration, WebAuthnError } from "@simplewebauthn/browser";
import { z } from "zod";
import { config } from "../config";
import { SyncedProfileSchema, type SyncedProfile } from "../storage/profile";
import { SavedProgressSchema, type SavedProgress } from "../storage/progress";
import { PasskeySummarySchema, SessionResponseSchema, SignedInResponseSchema } from "./schema";

export class AccountRequestError extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}

async function call<T extends z.ZodType>(path: string, schema: T, init: { method?: string; body?: unknown; signal?: AbortSignal } = {}): Promise<z.infer<T>> {
  let response: Response;
  try {
    response = await fetch(`${config.accountUrl}${path}`, {
      method: init.method ?? "GET", credentials: "include", cache: "no-store", signal: init.signal,
      headers: init.body === undefined ? undefined : { "Content-Type": "application/json" },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw error;
    throw new AccountRequestError(0, "Accounts are unreachable right now. Your progress is still saved in this browser.");
  }
  const data: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const message = z.object({ error: z.string() }).safeParse(data);
    throw new AccountRequestError(response.status, message.success ? message.data.error : "Accounts are unavailable right now. Try again later.");
  }
  return schema.parse(data);
}

const FlowStartSchema = z.object({ flowId: z.string(), options: z.record(z.string(), z.unknown()) });

/** Translate browser WebAuthn failures into learner-facing text. */
function passkeyError(error: unknown): never {
  if (error instanceof AccountRequestError) throw error;
  if (error instanceof WebAuthnError && error.code === "ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED") throw new AccountRequestError(409, "This device already has a passkey for your account.");
  if (error instanceof Error && (error.name === "NotAllowedError" || error.name === "AbortError")) throw new AccountRequestError(0, "The passkey request was cancelled.");
  throw new AccountRequestError(0, "Your browser couldn't use a passkey. Try again, or use a password instead.");
}

export const passkeysSupported = () => typeof window !== "undefined" && browserSupportsWebAuthn();

export const accountApi = {
  session: (signal?: AbortSignal) => call("/session", SessionResponseSchema, { signal }),
  signupWithPassword: (email: string, password: string) => call("/signup/password", SignedInResponseSchema, { method: "POST", body: { email, password } }),
  signinWithPassword: (email: string, password: string) => call("/signin/password", SignedInResponseSchema, { method: "POST", body: { email, password } }),
  recover: (email: string, code: string) => call("/recovery", SignedInResponseSchema, { method: "POST", body: { email, code } }),
  async registerPasskey(email?: string) {
    try {
      const start = await call("/passkey/register/options", FlowStartSchema, { method: "POST", body: email ? { email } : {} });
      const response = await startRegistration({ optionsJSON: start.options as unknown as Parameters<typeof startRegistration>[0]["optionsJSON"] });
      return await call("/passkey/register/verify", SignedInResponseSchema, { method: "POST", body: { flowId: start.flowId, response } });
    } catch (error) { passkeyError(error); }
  },
  async signinWithPasskey() {
    try {
      const start = await call("/passkey/signin/options", FlowStartSchema, { method: "POST", body: {} });
      const response = await startAuthentication({ optionsJSON: start.options as unknown as Parameters<typeof startAuthentication>[0]["optionsJSON"] });
      return await call("/passkey/signin/verify", SignedInResponseSchema, { method: "POST", body: { flowId: start.flowId, response } });
    } catch (error) { passkeyError(error); }
  },
  passkeys: () => call("/passkeys", z.object({ passkeys: z.array(PasskeySummarySchema) })),
  removePasskey: (id: string) => call("/passkeys", SignedInResponseSchema, { method: "DELETE", body: { id } }),
  changePassword: (newPassword: string, currentPassword?: string) => call("/password", SignedInResponseSchema, { method: "PUT", body: { newPassword, ...(currentPassword ? { currentPassword } : {}) } }),
  rotateRecoveryCode: () => call("/recovery-code", z.object({ recoveryCode: z.string() }), { method: "POST", body: {} }),
  signout: () => call("/signout", SessionResponseSchema, { method: "POST", body: {} }),
  deleteAccount: () => call("/account", SessionResponseSchema, { method: "DELETE", body: { confirm: "delete" } }),
  profile: () => call("/profile", z.object({ profile: SyncedProfileSchema.nullable() })),
  saveProfile: (profile: SyncedProfile) => call("/profile", z.object({ profile: SyncedProfileSchema }), { method: "PUT", body: { profile } }),
  progress: () => call("/progress", z.object({ progress: SavedProgressSchema.nullable() })),
  saveProgress: (progress: SavedProgress) => call("/progress", z.object({ progress: SavedProgressSchema }), { method: "PUT", body: { progress } }),
};
