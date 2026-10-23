import { describe, expect, it } from "vitest";
import { summarizeBalances } from "@/lib/queries";

describe("partner balance totals", () => {
  it("positive balances are receivable, negative are payable", () => {
    expect(summarizeBalances([100, -40, 0, 25.5, -10])).toEqual({ receivable: 125.5, payable: 50 });
  });
});
