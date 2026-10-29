import { describe, expect, it } from "vitest";
import { nextSort, sortRows } from "./sorting";

describe("sorting", () => {
  it("same column click flips direction, new column starts with its first direction", () => {
    expect(nextSort({ key: "name", dir: "asc" }, "name")).toEqual({ key: "name", dir: "desc" });
    expect(nextSort({ key: "name", dir: "asc" }, "balance", "desc")).toEqual({ key: "balance", dir: "desc" });
  });
  it("sorts numbers numerically and keeps empty values last in both directions", () => {
    const rows = [{ v: 10 }, { v: null }, { v: 2 }, { v: 33 }];
    expect(sortRows(rows, (r) => r.v, "asc").map((r) => r.v)).toEqual([2, 10, 33, null]);
    expect(sortRows(rows, (r) => r.v, "desc").map((r) => r.v)).toEqual([33, 10, 2, null]);
  });
  it("uses Turkish collation for names", () => {
    expect(sortRows(["Zeki", "Çelik", "Can"], (r) => r, "asc")).toEqual(["Can", "Çelik", "Zeki"]);
  });
});
