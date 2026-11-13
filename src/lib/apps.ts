/** Nox Cloud uygulama ailesi: her sayfa tek bir uygulamaya aittir (veri sahipliği sınırları). */
export type AppId = "cloud" | "stock" | "sales" | "finance" | "people";

export const APPS: { id: AppId; name: string; tagline: string; home: string; paths: string[] }[] = [
  { id: "cloud", name: "Nox Cloud", tagline: "Platform & yönetim", home: "/", paths: ["/", "/kullanicilar", "/ayarlar"] },
  { id: "stock", name: "NoxStock", tagline: "Stok & depo", home: "/urunler", paths: ["/urunler", "/stok-hareketleri", "/sayim", "/depolar", "/etiketler", "/satin-alma-onerisi"] },
  { id: "sales", name: "NoxSales", tagline: "Satış & POS", home: "/pos", paths: ["/pos", "/faturalar", "/irsaliyeler"] },
  { id: "finance", name: "NoxFinance", tagline: "Cari & finans", home: "/cariler", paths: ["/cariler", "/kasa-banka", "/tahsilatlar", "/cek-senet", "/vade-takibi", "/raporlar"] },
  { id: "people", name: "NoxPeople", tagline: "Personel & maaş", home: "/hesabim", paths: ["/personel", "/hesabim"] },
];

export function appForPath(path: string): AppId {
  for (const a of APPS) {
    if (a.paths.some((p) => (p === "/" ? path === "/" : path === p || path.startsWith(p + "/")))) return a.id;
  }
  return "cloud";
}

/** Lisanslanabilir uygulamalar (Nox Cloud her zaman açık). */
export type LicensedApp = Exclude<AppId, "cloud" | "people">;
export const LICENSED_APPS: LicensedApp[] = ["stock", "sales", "finance"];

/** Lisans modülleri, ait oldukları uygulamaya göre gruplu. */
export const APP_MODULES: Record<LicensedApp, { key: string; label: string }[]> = {
  stock: [{ key: "counts", label: "Stok sayımı" }],
  sales: [{ key: "pos", label: "POS satış" }, { key: "documents", label: "Faturalar & irsaliye" }],
  finance: [{ key: "instruments", label: "Çek & senet" }, { key: "reports", label: "Kâr & zarar" }],
};
export const CLOUD_MODULES = [{ key: "staff", label: "Personel" }];
export const ALL_MODULES = [...Object.values(APP_MODULES).flat(), ...CLOUD_MODULES].map((m) => m.key);

/** Paket şablonları — şimdilik yeni şirketler "Tam erişim" ile başlar. */
export const PLAN_TEMPLATES: { id: string; name: string; apps: LicensedApp[]; modules: string[]; max_products: number; max_users: number }[] = [
  { id: "full", name: "Tam erişim", apps: LICENSED_APPS, modules: ALL_MODULES, max_products: 500, max_users: 3 },
  { id: "starter", name: "Starter", apps: ["stock"], modules: ["counts"], max_products: 500, max_users: 2 },
  { id: "growth", name: "Growth", apps: ["stock", "sales"], modules: ["counts", "pos", "documents", "staff"], max_products: 2500, max_users: 5 },
  { id: "enterprise", name: "Enterprise", apps: LICENSED_APPS, modules: ALL_MODULES, max_products: 20000, max_users: 25 },
];

/** Uygulama lisanslı mı? (lisans bilinmiyorsa açık say). */
export function appLicensed(app: AppId, apps: string[] | null | undefined) {
  return app === "cloud" || app === "people" || !apps || apps.includes(app);
}
