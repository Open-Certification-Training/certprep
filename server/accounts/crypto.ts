import { createHash, randomBytes, randomInt, scrypt as scryptCallback, timingSafeEqual, type ScryptOptions } from "node:crypto";

// Each hash needs ~32 MiB; run at most two at once so bursts cannot exhaust the container's memory.
let running = 0;
const waiting: (() => void)[] = [];
async function scrypt(secret: string, salt: Buffer, length: number, options: ScryptOptions) {
  // A finishing hash hands its slot directly to the next waiter.
  if (running >= 2) await new Promise<void>(resolve => waiting.push(resolve));
  else running++;
  try { return await new Promise<Buffer>((resolve, reject) => scryptCallback(secret, salt, length, options, (error, key) => error ? reject(error) : resolve(key))); }
  finally { const next = waiting.shift(); if (next) next(); else running--; }
}

// N=2^15, r=8 uses ~32 MiB per hash; maxmem leaves headroom for Node's accounting.
const PARAMS = { N: 32768, r: 8, p: 1 } as const;
const KEY_LENGTH = 32;

export async function hashSecret(secret: string) {
  const salt = randomBytes(16);
  const key = await scrypt(secret.normalize("NFKC"), salt, KEY_LENGTH, { ...PARAMS, maxmem: 64 * 1024 * 1024 });
  return `scrypt$${PARAMS.N}$${PARAMS.r}$${PARAMS.p}$${salt.toString("base64url")}$${key.toString("base64url")}`;
}

export async function verifySecret(secret: string, stored: string | null | undefined) {
  // Always do comparable work so unknown accounts are not distinguishable by timing.
  const parts = (stored ?? DUMMY_HASH).split("$");
  if (parts.length !== 6 || parts[0] !== "scrypt") return false;
  const [, n, r, p, salt, expected] = parts;
  const expectedKey = Buffer.from(expected, "base64url");
  const key = await scrypt(secret.normalize("NFKC"), Buffer.from(salt, "base64url"), expectedKey.length,
    { N: Number(n), r: Number(r), p: Number(p), maxmem: 64 * 1024 * 1024 });
  return stored !== null && stored !== undefined && key.length === expectedKey.length && timingSafeEqual(key, expectedKey);
}
const DUMMY_HASH = `scrypt$${PARAMS.N}$${PARAMS.r}$${PARAMS.p}$${Buffer.alloc(16).toString("base64url")}$${Buffer.alloc(KEY_LENGTH).toString("base64url")}`;

export const newToken = () => randomBytes(32).toString("base64url");
export const newFlowId = () => randomBytes(18).toString("base64url");
export const tokenDigest = (token: string) => createHash("sha256").update(token).digest("hex");

// Crockford base32 without I, L, O, U to avoid transcription mistakes.
const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
export function newRecoveryCode() {
  return Array.from({ length: 20 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");
}
export const formatRecoveryCode = (code: string) => code.match(/.{1,5}/g)!.join("-");
