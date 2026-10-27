import { describe, expect, it } from "vitest";
import { defaultPermissions, pageAllowed } from "@/lib/permissions";

describe("dinamik yetkiler", () => {
  it("üye varsayılan olarak kâr & zarar raporunu göremez", () => {
    expect(defaultPermissions("member")).not.toContain("reports.view");
  });
  it("üye varsayılan olarak POS satışı yapabilir", () => {
    expect(defaultPermissions("member")).toContain("pos.sell");
  });
  it("yönetici varsayılan olarak fatura iptal edebilir", () => {
    expect(defaultPermissions("admin")).toContain("documents.cancel");
  });
  it("POS yetkisi kaldırılan kullanıcı POS sayfasına giremez", () => {
    expect(pageAllowed("/pos", ["documents.view"])).toBe(false);
  });
  it("fatura görüntüleme yetkisi fatura detayını da açar", () => {
    expect(pageAllowed("/faturalar/abc", ["documents.view"])).toBe(true);
  });
});

import { PERMISSION_PRESETS, matchPreset } from "@/lib/permissions";
describe("yetki grupları", () => {
  it("kasiyer yalnızca POS sayfasını görür", () => {
    const c = PERMISSION_PRESETS.find((p) => p.id === "cashier")!;
    expect(pageAllowed("/pos", c.permissions)).toBe(true);
    expect(pageAllowed("/kasa-banka", c.permissions)).toBe(false);
    expect(pageAllowed("/raporlar", c.permissions)).toBe(false);
  });
  it("kutucuk değişince grup özel olur", () => {
    expect(matchPreset(["pos.sell"])?.id).toBe("cashier");
    expect(matchPreset(["pos.sell", "reports.view"])).toBeUndefined();
  });
});
