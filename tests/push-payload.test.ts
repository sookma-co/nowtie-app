import { describe, expect, it } from "vitest";
import { buildPushPayload } from "@/lib/push-payload";

describe("buildPushPayload", () => {
  const base = { tenantName: "Kopi Senja", counterLabel: "Konter 3", number: "123", ticketId: "t1", orderId: "o1" };
  it("ready message names the counter", () => {
    const p = buildPushPayload({ ...base, kind: "ready" });
    expect(p.title).toBe("Pesanan 123 siap!");
    expect(p.body).toBe("Kopi Senja: ambil di Konter 3");
    expect(p.tag).toBe("order-o1");
  });
  it("reminder replaces the same notification", () => {
    const p = buildPushPayload({ ...base, kind: "reminder", counterLabel: "" });
    expect(p.title).toContain("Pengingat");
    expect(p.body).toBe("Kopi Senja: silakan ambil di konter");
    expect(p.tag).toBe("order-o1");
  });
});
