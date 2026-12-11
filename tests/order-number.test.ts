import { describe, expect, it } from "vitest";
import { normalizeOrderNumber } from "@/lib/order-number";

describe("normalizeOrderNumber", () => {
  it.each([
    ["124", "124"],
    [" 124 ", "124"],
    ["#124", "124"],
    ["007", "7"],
    ["a12", "A12"],
    ["A-12", "A12"],
    ["a 12", "A12"],
    ["Ｂ７", "B7"], // full-width characters from some keyboards
  ])("%s -> %s", (input, expected) => {
    expect(normalizeOrderNumber(input)).toBe(expected);
  });

  it.each(["", "   ", "12345678901", "12;drop", "<b>", "١٢"])("rejects %s", (input) => {
    expect(normalizeOrderNumber(input)).toBeNull();
  });
});
