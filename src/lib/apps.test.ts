import { describe, it, expect } from "vitest";
import { appLicensed, PLAN_TEMPLATES } from "./apps";
describe("uygulama lisansı", () => {
  it("lisansta olmayan uygulama kapalı", () => expect(appLicensed("finance", ["stock"])).toBe(false));
  it("Nox Cloud her zaman açık", () => expect(appLicensed("cloud", [])).toBe(true));
  it("yeni şirket şablonu tüm uygulamaları içerir", () => expect(PLAN_TEMPLATES[0]?.apps).toEqual(["stock", "sales", "finance", "people"]));
});
