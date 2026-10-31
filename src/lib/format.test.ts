import { describe, expect, it } from "vitest";
import { calcTotals } from "./format";

describe("invoice discounts", () => {
  it("applies four sequential discounts before VAT", () => {
    expect(calcTotals([{ quantity: 1, unit_price: 1000, discount_rate: 10, discount_rate2: 10, discount_rate3: 10, discount_rate4: 10, vat_rate: 20 }])).toEqual({ subtotal: 1000, discount: 343.9, vat: 131.22, grand: 787.32 });
  });
  it("preserves existing single-discount invoices", () => {
    expect(calcTotals([{ quantity: 2, unit_price: 100, discount_rate: 10, vat_rate: 20 }]).grand).toBe(216);
  });
  it("allows full discount and zero-price sales", () => {
    expect(calcTotals([{ quantity: 1, unit_price: 100, discount_rate: 0, discount_rate2: 0, discount_rate3: 0, discount_rate4: 100, vat_rate: 20 }]).grand).toBe(0);
  });
});