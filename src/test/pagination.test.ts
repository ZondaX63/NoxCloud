import { describe, expect, it } from "vitest";
import { pageSlice } from "@/lib/pagination";

const rows = Array.from({ length: 53 }, (_, i) => i + 1);

describe("pageSlice", () => {
  it("returns 25 rows on the first page", () => {
    const r = pageSlice(rows, 1, 25);
    expect(r.rows).toHaveLength(25);
    expect(r.pages).toBe(3);
  });
  it("last page holds the remainder", () => {
    expect(pageSlice(rows, 3, 25).rows).toEqual([51, 52, 53]);
  });
  it("clamps an out-of-range page after filtering shrinks the list", () => {
    const r = pageSlice(rows.slice(0, 8), 4, 10);
    expect(r.page).toBe(1);
    expect(r.rows).toHaveLength(8);
  });
});
