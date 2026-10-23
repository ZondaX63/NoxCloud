import { describe, expect, it } from "vitest";
import { agingReport, bucketIndex, purchaseSuggestions } from "@/lib/insights";

const today = new Date("2026-10-23T12:00:00Z");
describe("vade yaşlandırma", () => {
  it("gecikme gününe göre dilim seçer", () => {
    expect(bucketIndex("2026-11-01", "2026-10-01", today)).toBe(0);
    expect(bucketIndex("2026-10-10", "2026-10-01", today)).toBe(1);
    expect(bucketIndex("2026-08-30", "2026-08-01", today)).toBe(2);
    expect(bucketIndex("2026-01-01", "2026-01-01", today)).toBe(4);
  });
  it("yalnızca açık kalan tutarı ve onaylı belgeleri sayar", () => {
    const rows = agingReport([
      { id: "1", type: "sale_invoice", status: "partially_paid", grand_total: 1000, paid_amount: 400, due_date: "2026-10-10", doc_date: "2026-10-01", business_partner_id: "p" },
      { id: "2", type: "sale_invoice", status: "cancelled", grand_total: 500, paid_amount: 0, due_date: null, doc_date: "2026-01-01", business_partner_id: "p" },
      { id: "3", type: "purchase_invoice", status: "approved", grand_total: 300, paid_amount: 0, due_date: null, doc_date: "2026-05-01", business_partner_id: "p" },
    ], today);
    expect(rows.find(r => r.side === "receivable")?.buckets).toEqual([0, 600, 0, 0, 0]);
    expect(rows.find(r => r.side === "payable")?.buckets[4]).toBe(300);
  });
});

describe("satın alma önerisi", () => {
  it("kritik altı ürüne kritik×2 hedefine kadar önerir", () => {
    const s = purchaseSuggestions([{ id: "a", quantity: 2, critical_stock_level: 5, is_active: true }], new Map());
    expect(s[0]?.suggested).toBe(8);
  });
  it("satış hızını 30 günlük kapsamayla hesaba katar", () => {
    const s = purchaseSuggestions([{ id: "a", quantity: 3, critical_stock_level: 5, is_active: true }], new Map([["a", 90]]));
    expect(s[0]?.suggested).toBe(27);
  });
  it("barkod girilmiş gibi hatalı kritik seviyeyi atlar", () => {
    expect(purchaseSuggestions([{ id: "a", quantity: 0, critical_stock_level: 986494488, is_active: true }], new Map())).toEqual([]);
  });
  it("yeterli stoklu ürünü önermez", () => {
    expect(purchaseSuggestions([{ id: "a", quantity: 50, critical_stock_level: 5, is_active: true }], new Map())).toEqual([]);
  });
});
