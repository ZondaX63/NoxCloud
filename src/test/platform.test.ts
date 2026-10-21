import { describe, expect, it } from "vitest";
import { daysLeft } from "@/lib/platform";
const now = new Date("2026-10-21T12:00:00Z");
describe("license days left", () => {
  it("unlimited license has no end", () => expect(daysLeft(null, now)).toBeNull());
  it("license ending in 30 days reports 30", () => expect(daysLeft("2026-11-20T12:00:00Z", now)).toBe(30));
  it("expired license reports negative days", () => expect(daysLeft("2026-10-11T12:00:00Z", now)).toBe(-10));
});
