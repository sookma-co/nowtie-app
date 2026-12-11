import { beforeAll, describe, expect, it } from "vitest";
import { seal, unseal } from "@/server/demo-crypto";

beforeAll(() => {
  process.env.VAPID_PRIVATE_KEY = "test-private-key-for-sealing-only";
});

describe("demo sealed tokens", () => {
  it("round-trips a value", () => {
    const t = seal({ n: "123", c: { endpoint: "https://fcm.googleapis.com/x" } });
    expect(unseal<{ n: string }>(t)?.n).toBe("123");
  });
  it("rejects tampered tokens", () => {
    const t = seal({ n: "123" });
    const bad = t.slice(0, -2) + (t.endsWith("A") ? "BB" : "AA");
    expect(unseal(bad)).toBeNull();
    expect(unseal("garbage")).toBeNull();
  });
  it("rejects expired tokens", () => {
    expect(unseal(seal({ n: "1" }, -1))).toBeNull();
  });
  it("hides the contents", () => {
    expect(seal({ n: "SECRET123" })).not.toContain("SECRET");
  });
});
