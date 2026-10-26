import { describe, it, expect } from "vitest";
import { matchesAll } from "./search";
describe("matchesAll", () => {
  it("kelime sırası fark etmez", () => {
    for (const q of ["alt far braketi", "far alt braketi", "far braketi alt"]) expect(matchesAll("Alt Far Braketi", q)).toBe(true);
  });
  it("eksik kelime eşleşmez", () => { expect(matchesAll("Far Braketi", "alt far")).toBe(false); });
});
