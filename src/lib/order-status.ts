export type OrderStatus = "preparing" | "ready" | "picked_up" | "cancelled";

/** What the customer page needs. Never includes ids, tokens or other customers. */
export type TicketView = {
  tenantName: string;
  counterLabel: string;
  number: string;
  status: OrderStatus;
  pushEnabled: boolean;
  ticketId: string;
};

export function isOpen(status: OrderStatus): boolean {
  return status === "preparing" || status === "ready";
}
