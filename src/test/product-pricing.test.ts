import { describe, it, expect } from "vitest";
import { productPricing, discountedCost, parseCodes, type Product } from "@/lib/product-pricing";
const p = {
  purchase_price: 100,
  purchase_discount1: 10,
  purchase_discount2: 20,
  purchase_discount3: 0,
  purchase_discount4: 0,
  cost_currency: "EUR",
  currency: "TRY",
  sale_price: 5000,
  pricing_mode: "auto",
  target_profit_percent: 30,
  vat_rate: 20,
} as Product;
describe("product pricing", () => {
  it("applies discounts sequentially", () => expect(discountedCost(p)).toBe(72));
  it("uses TCMB selling without a safety margin and adds VAT once", () => {
    const x = productPricing(p, { EUR: { rate: 50 } });
    expect(x.cost).toBe(3600);
    expect(x.sale).toBe(4680);
    expect(x.final).toBe(5616);
  });
  it("manual TRY price stays unchanged when FX moves", () => {
    expect(productPricing({ ...p, pricing_mode: "manual" }, { EUR: { rate: 60 } }).sale).toBe(5000);
  });
  it("automatic price changes with FX", () =>
    expect(productPricing(p, { EUR: { rate: 60 } }).sale).toBe(5616));
  it("missing FX blocks automatic pricing rather than using zero", () =>
    expect(productPricing(p).sale).toBeNull());
  it("separates margin from markup", () => {
    const x = productPricing(p, { EUR: { rate: 50 } });
    expect(x.markup).toBe(30);
    expect(x.margin).toBeCloseTo(23.076923);
  });
  it("deduplicates comma-separated codes", () =>
    expect(parseCodes("123,456;123")).toEqual(["123", "456"]));
});
