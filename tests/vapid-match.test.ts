import { describe, expect, it } from "vitest";
import { generateVAPIDKeys } from "web-push";
import { vapidKeysMatch } from "@/server/demo-push";

describe("vapidKeysMatch", () => {
  it("accepts a real pair and rejects a mixed pair", () => {
    const a = generateVAPIDKeys();
    const b = generateVAPIDKeys();
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY = a.publicKey;
    process.env.VAPID_PRIVATE_KEY = a.privateKey;
    expect(vapidKeysMatch()).toBe(true);
    process.env.VAPID_PRIVATE_KEY = b.privateKey;
    expect(vapidKeysMatch()).toBe(false);
  });
});
