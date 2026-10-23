import { describe, expect, it } from "vitest";
import { PAGE_SIZE, splitPage, summarizeOpenDocs } from "@/lib/customer360";

const now = new Date("2026-10-23T12:00:00Z");
describe("Customer 360 summaries", () => {
  it("splits open invoices into receivable and payable remainders", () => {
    const r = summarizeOpenDocs([
      { type: "sale_invoice", status: "partially_paid", grand_total: 1000, paid_amount: 400, due_date: null },
      { type: "purchase_invoice", status: "approved", grand_total: 250, paid_amount: 0, due_date: null },
    ], now);
    expect(r).toEqual({ openReceivable: 600, openPayable: 250, overdue: 0, openCount: 2 });
  });
  it("ignores cancelled, fully paid and non-invoice documents", () => {
    const r = summarizeOpenDocs([
      { type: "sale_invoice", status: "cancelled", grand_total: 500, paid_amount: 0, due_date: null },
      { type: "sale_invoice", status: "approved", grand_total: 500, paid_amount: 500, due_date: null },
      { type: "offer", status: "approved", grand_total: 900, paid_amount: 0, due_date: null },
    ], now);
    expect(r.openCount).toBe(0);
  });
  it("counts only past-due remainders as overdue", () => {
    const r = summarizeOpenDocs([
      { type: "sale_invoice", status: "approved", grand_total: 300, paid_amount: 100, due_date: "2026-10-01" },
      { type: "sale_invoice", status: "approved", grand_total: 300, paid_amount: 0, due_date: "2026-11-30" },
    ], now);
    expect(r.overdue).toBe(200);
  });
  it("uses the extra row only to signal another page", () => {
    const full = splitPage(Array.from({ length: PAGE_SIZE + 1 }, (_, i) => i));
    expect(full.rows).toHaveLength(PAGE_SIZE);
    expect(full.hasMore).toBe(true);
    expect(splitPage([1, 2]).hasMore).toBe(false);
  });
});

import { newDocTypeFor } from "@/lib/customer360";
describe("Customer 360 new document", () => {
  it("opens a purchase invoice for suppliers and a sale invoice otherwise", () => {
    expect(newDocTypeFor("supplier")).toBe("purchase_invoice");
    expect(newDocTypeFor("customer")).toBe("sale_invoice");
    expect(newDocTypeFor("both")).toBe("sale_invoice");
  });
});
