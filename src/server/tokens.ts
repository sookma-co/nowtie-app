import "server-only";
import { createHash, randomBytes } from "node:crypto";

/** 256-bit random token for a customer's order link. */
export function newTicketToken(): string {
  return randomBytes(32).toString("base64url");
}

/** Only the SHA-256 hash (hex) is stored, never the token itself. */
export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function isWellFormedToken(token: string): boolean {
  return /^[A-Za-z0-9_-]{43}$/.test(token);
}

/** Short, one-way key for an IP address, so rate limits never store raw IPs. */
export function ipKey(ip: string): string {
  return createHash("sha256").update("nowtie-ip:" + ip).digest("base64url").slice(0, 16);
}
