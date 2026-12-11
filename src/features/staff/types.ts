import type { OrderStatus } from "@/lib/order-status";

export type BoardOrder = {
  id: string;
  number: string;
  status: OrderStatus;
  createdAt: string;
  readyAt: string | null;
  reminders: number;
  pushCount: number;
  ticketCount: number;
};
