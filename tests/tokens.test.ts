import { describe, expect, it } from "vitest";
import { hashToken, ipKey, isWellFormedToken, newTicketToken } from "@/server/tokens";

describe("ticket tokens", () => {
  it("are 256-bit, url-safe and unique", () => {
    const a = newTicketToken();
    const b = newTicketToken();
    expect(isWellFormedToken(a)).toBe(true);
    expect(a).not.toBe(b);
  });
  it("hash to 64 hex chars that match the database check", () => {
    expect(hashToken("x")).toMatch(/^[0-9a-f]{64}$/);
    expect(hashToken("x")).toBe(hashToken("x"));
  });
  it("rejects malformed tokens before any database call", () => {
    expect(isWellFormedToken("../../etc")).toBe(false);
    expect(isWellFormedToken("a".repeat(44))).toBe(false);
  });
  it("never keeps the raw IP", () => {
    expect(ipKey("203.0.113.7")).not.toContain("203");
  });
});
