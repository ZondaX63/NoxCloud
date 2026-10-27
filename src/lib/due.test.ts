import { describe, it, expect } from "vitest";
import { overdueDays } from "./due";
const now = new Date(2026, 9, 27);
describe("overdueDays", () => {
  it("counts days past due on open balance", () => expect(overdueDays("2026-10-20", 100, "approved", now)).toBe(7));
  it("paid invoices are never overdue", () => expect(overdueDays("2026-10-20", 0, "paid", now)).toBe(0));
  it("cancelled invoices are never overdue", () => expect(overdueDays("2026-10-20", 100, "cancelled", now)).toBe(0));
});
