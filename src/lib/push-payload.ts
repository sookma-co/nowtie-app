export type PushPayload = {
  title: string;
  body: string;
  /** Ticket id, so the service worker can reopen the right order page. */
  tid: string;
  /** One notification per order: a reminder replaces the earlier one. */
  tag: string;
};

export function buildPushPayload(input: {
  kind: "ready" | "reminder";
  tenantName: string;
  counterLabel: string;
  number: string;
  ticketId: string;
  orderId: string;
}): PushPayload {
  const where = input.counterLabel ? `ambil di ${input.counterLabel}` : "silakan ambil di konter";
  return {
    title:
      input.kind === "ready"
        ? `Pesanan ${input.number} siap!`
        : `Pengingat: pesanan ${input.number} sudah siap`,
    body: `${input.tenantName}: ${where}`,
    tid: input.ticketId,
    tag: `order-${input.orderId}`,
  };
}
