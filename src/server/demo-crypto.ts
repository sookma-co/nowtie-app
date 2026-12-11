import "server-only";
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

/**
 * Two-phone demo without a database: everything the server needs travels
 * inside sealed tokens (AES-256-GCM, key derived from the VAPID private key).
 * Phones can carry them but cannot read or forge them.
 */
function key(): Buffer {
  const secret = process.env.VAPID_PRIVATE_KEY;
  if (!secret) throw new Error("VAPID_PRIVATE_KEY missing");
  return createHash("sha256").update("nowtie-demo-seal:" + secret).digest();
}

export function seal(value: unknown, ttlSeconds = 12 * 3600): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const body = Buffer.concat([cipher.update(JSON.stringify({ v: value, exp: Date.now() + ttlSeconds * 1000 })), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString("base64url");
}

export function unseal<T>(token: string): T | null {
  try {
    const raw = Buffer.from(token, "base64url");
    if (raw.length < 29 || raw.length > 4000) return null;
    const decipher = createDecipheriv("aes-256-gcm", key(), raw.subarray(0, 12));
    decipher.setAuthTag(raw.subarray(12, 28));
    const json = Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString("utf8");
    const { v, exp } = JSON.parse(json) as { v: T; exp: number };
    return Date.now() < exp ? v : null;
  } catch {
    return null;
  }
}
