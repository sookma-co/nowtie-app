/**
 * Order numbers come from the store's own receipt ("124", "A-12", "#57").
 * We store them in one canonical form so "a12", "A 12" and "#A12" match.
 */
export const ORDER_NUMBER_MAX = 8;

export function normalizeOrderNumber(raw: string): string | null {
  const cleaned = raw
    .normalize("NFKC")
    .toUpperCase()
    .replace(/[\s#\-.]/g, "");
  if (!/^[A-Z0-9]{1,8}$/.test(cleaned)) return null;
  // Drop leading zeros on purely numeric numbers: "007" and "7" are the same order.
  if (/^\d+$/.test(cleaned)) return String(Number.parseInt(cleaned, 10));
  return cleaned;
}
