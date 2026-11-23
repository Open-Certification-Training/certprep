import { chmodSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { randomBytes, randomUUID } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { tokenDigest } from "./crypto";

export const SESSION_TTL_MS = 30 * 24 * 3_600_000;
const SESSION_RENEW_MS = 24 * 3_600_000;
export const RECOVERY_WINDOW_MS = 15 * 60_000;
export const MAX_SYNC_BYTES = 2 * 1024 * 1024;

export type UserRow = { id: string; email: string; userHandle: string; passwordHash: string | null; recoveryHash: string; createdAt: number };
export type PasskeyRow = { id: string; userId: string; publicKey: Uint8Array<ArrayBuffer>; counter: number; transports: string[]; deviceType: string | null; createdAt: number; lastUsedAt: number | null };
export type SessionInfo = { user: UserRow; recovering: boolean; tokenHash: string };

export function accountsConfig(env: NodeJS.ProcessEnv = process.env) {
  return { path: env.ACCOUNTS_DB_PATH ?? ".data/accounts.sqlite" };
}

export function createAccountStore(options: { path: string; now?: () => number }) {
  const now = options.now ?? Date.now;
  if (options.path !== ":memory:") mkdirSync(dirname(options.path), { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(options.path, { timeout: 2000 });
  if (options.path !== ":memory:") chmodSync(options.path, 0o600);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA synchronous = NORMAL;
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, user_handle TEXT NOT NULL UNIQUE,
      password_hash TEXT, recovery_hash TEXT NOT NULL, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL) STRICT;
    CREATE TABLE IF NOT EXISTS passkeys (
      id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      public_key BLOB NOT NULL, counter INTEGER NOT NULL, transports TEXT NOT NULL, device_type TEXT,
      created_at INTEGER NOT NULL, last_used_at INTEGER) STRICT;
    CREATE INDEX IF NOT EXISTS passkeys_user ON passkeys(user_id);
    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL, recovery_until INTEGER) STRICT;
    CREATE INDEX IF NOT EXISTS sessions_user ON sessions(user_id);
    CREATE INDEX IF NOT EXISTS sessions_expiry ON sessions(expires_at);
    CREATE TABLE IF NOT EXISTS profiles (user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, data TEXT NOT NULL, updated_at INTEGER NOT NULL) STRICT;
    CREATE TABLE IF NOT EXISTS progress (user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, data TEXT NOT NULL, revision INTEGER NOT NULL, updated_at INTEGER NOT NULL) STRICT;
    PRAGMA user_version = 1;
  `);

  const toUser = (row: Record<string, unknown> | undefined): UserRow | undefined => row && {
    id: String(row.id), email: String(row.email), userHandle: String(row.user_handle),
    passwordHash: row.password_hash === null ? null : String(row.password_hash), recoveryHash: String(row.recovery_hash), createdAt: Number(row.created_at),
  };
  const toPasskey = (row: Record<string, unknown>): PasskeyRow => ({
    id: String(row.id), userId: String(row.user_id), publicKey: new Uint8Array(row.public_key as Uint8Array), counter: Number(row.counter),
    transports: JSON.parse(String(row.transports)), deviceType: row.device_type === null ? null : String(row.device_type),
    createdAt: Number(row.created_at), lastUsedAt: row.last_used_at === null ? null : Number(row.last_used_at),
  });
  const transaction = <T>(work: () => T): T => {
    db.exec("BEGIN IMMEDIATE");
    try { const result = work(); db.exec("COMMIT"); return result; }
    catch (error) { db.exec("ROLLBACK"); throw error; }
  };

  return {
    transaction,
    userByEmail: (email: string) => toUser(db.prepare("SELECT * FROM users WHERE email = ?").get(email)),
    userById: (id: string) => toUser(db.prepare("SELECT * FROM users WHERE id = ?").get(id)),
    createUser(input: { email: string; passwordHash: string | null; recoveryHash: string; userHandle?: string }) {
      const user: UserRow = { id: randomUUID(), email: input.email, userHandle: input.userHandle ?? randomBytes(16).toString("base64url"), passwordHash: input.passwordHash, recoveryHash: input.recoveryHash, createdAt: now() };
      db.prepare("INSERT INTO users(id,email,user_handle,password_hash,recovery_hash,created_at,updated_at) VALUES(?,?,?,?,?,?,?)")
        .run(user.id, user.email, user.userHandle, user.passwordHash, user.recoveryHash, user.createdAt, user.createdAt);
      return user;
    },
    setPassword(userId: string, hash: string | null) { db.prepare("UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?").run(hash, now(), userId); },
    setRecovery(userId: string, hash: string) { db.prepare("UPDATE users SET recovery_hash = ?, updated_at = ? WHERE id = ?").run(hash, now(), userId); },
    deleteUser(userId: string) { db.prepare("DELETE FROM users WHERE id = ?").run(userId); },

    passkeys: (userId: string) => db.prepare("SELECT * FROM passkeys WHERE user_id = ? ORDER BY created_at").all(userId).map(toPasskey),
    passkey(id: string) { const row = db.prepare("SELECT * FROM passkeys WHERE id = ?").get(id); return row ? toPasskey(row) : undefined; },
    addPasskey(input: Omit<PasskeyRow, "createdAt" | "lastUsedAt">) {
      db.prepare("INSERT INTO passkeys(id,user_id,public_key,counter,transports,device_type,created_at,last_used_at) VALUES(?,?,?,?,?,?,?,NULL)")
        .run(input.id, input.userId, input.publicKey, input.counter, JSON.stringify(input.transports), input.deviceType, now());
    },
    usePasskey(id: string, counter: number) { db.prepare("UPDATE passkeys SET counter = ?, last_used_at = ? WHERE id = ?").run(counter, now(), id); },
    deletePasskey(userId: string, id: string) { return Number(db.prepare("DELETE FROM passkeys WHERE id = ? AND user_id = ?").run(id, userId).changes) > 0; },

    createSession(userId: string, token: string, recovering = false) {
      const at = now();
      db.prepare("DELETE FROM sessions WHERE expires_at <= ?").run(at);
      db.prepare("INSERT INTO sessions(token_hash,user_id,created_at,expires_at,recovery_until) VALUES(?,?,?,?,?)")
        .run(tokenDigest(token), userId, at, at + SESSION_TTL_MS, recovering ? at + RECOVERY_WINDOW_MS : null);
    },
    /** Resolve a session token; renews the sliding expiry at most once a day. Returns whether the cookie should be reissued. */
    session(token: string): (SessionInfo & { renewed: boolean }) | undefined {
      const tokenHash = tokenDigest(token), at = now();
      const row = db.prepare("SELECT * FROM sessions WHERE token_hash = ?").get(tokenHash);
      if (!row) return undefined;
      if (Number(row.expires_at) <= at) { db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(tokenHash); return undefined; }
      const user = toUser(db.prepare("SELECT * FROM users WHERE id = ?").get(String(row.user_id)));
      if (!user) return undefined;
      const renewed = Number(row.expires_at) - at < SESSION_TTL_MS - SESSION_RENEW_MS;
      if (renewed) db.prepare("UPDATE sessions SET expires_at = ? WHERE token_hash = ?").run(at + SESSION_TTL_MS, tokenHash);
      return { user, tokenHash, renewed, recovering: row.recovery_until !== null && Number(row.recovery_until) > at };
    },
    endRecovery(tokenHash: string) { db.prepare("UPDATE sessions SET recovery_until = NULL WHERE token_hash = ?").run(tokenHash); },
    deleteSession(tokenHash: string) { db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(tokenHash); },
    deleteOtherSessions(userId: string, keepHash: string) { db.prepare("DELETE FROM sessions WHERE user_id = ? AND token_hash <> ?").run(userId, keepHash); },

    profile(userId: string) { const row = db.prepare("SELECT data FROM profiles WHERE user_id = ?").get(userId); return row ? JSON.parse(String(row.data)) as unknown : null; },
    saveProfile(userId: string, data: unknown) {
      db.prepare("INSERT INTO profiles(user_id,data,updated_at) VALUES(?,?,?) ON CONFLICT(user_id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at")
        .run(userId, JSON.stringify(data), now());
    },
    progress(userId: string) { const row = db.prepare("SELECT data FROM progress WHERE user_id = ?").get(userId); return row ? JSON.parse(String(row.data)) as unknown : null; },
    saveProgress(userId: string, data: unknown) {
      const json = JSON.stringify(data);
      if (Buffer.byteLength(json) > MAX_SYNC_BYTES) throw new RangeError("Synchronized progress is too large.");
      db.prepare("INSERT INTO progress(user_id,data,revision,updated_at) VALUES(?,?,1,?) ON CONFLICT(user_id) DO UPDATE SET data = excluded.data, revision = revision + 1, updated_at = excluded.updated_at")
        .run(userId, json, now());
    },
    close() { db.close(); },
  };
}
export type AccountStore = ReturnType<typeof createAccountStore>;
