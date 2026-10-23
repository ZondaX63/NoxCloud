import { describe, expect, it } from "vitest";
import { APPS, appForPath } from "@/lib/apps";

describe("Nox Cloud app ownership", () => {
  it("maps pages to owning apps", () => {
    expect(appForPath("/pos")).toBe("sales");
    expect(appForPath("/faturalar/yeni")).toBe("sales");
    expect(appForPath("/urunler")).toBe("stock");
    expect(appForPath("/cariler/abc")).toBe("finance");
    expect(appForPath("/")).toBe("cloud");
  });
  it("each page belongs to exactly one app", () => {
    const all = APPS.flatMap((a) => a.paths);
    expect(new Set(all).size).toBe(all.length);
  });
});
