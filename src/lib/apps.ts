/** Pages have one owning app; dependent lookups do not change data ownership. */
export type AppId = "cloud" | "stock" | "sales" | "finance" | "people";
export type LicensedApp = Exclude<AppId, "cloud">;
export const APPS: { id: AppId; name: string; tagline: string; home: string; paths: string[] }[] = [
  { id: "cloud", name: "Nox Cloud", tagline: "Platform & yönetim", home: "/ozet", paths: ["/ozet", "/kullanicilar", "/ayarlar"] },
  { id: "stock", name: "NoxStock", tagline: "Stok & depo", home: "/urunler", paths: ["/urunler", "/stok-hareketleri", "/sayim", "/depolar", "/etiketler", "/satin-alma-onerisi"] },
  { id: "sales", name: "NoxSales", tagline: "Satış & POS", home: "/pos", paths: ["/pos", "/faturalar", "/irsaliyeler"] },
  { id: "finance", name: "NoxFinance", tagline: "Cari & finans", home: "/cariler", paths: ["/cariler", "/kasa-banka", "/tahsilatlar", "/cek-senet", "/vade-takibi", "/raporlar"] },
  { id: "people", name: "NoxPeople", tagline: "Personel & ödemeler", home: "/hesabim", paths: ["/personel", "/hesabim"] },
];
export function appForPath(path: string): AppId {
  return APPS.find(a => a.paths.some(p => path === p || path.startsWith(p + "/")))?.id ?? "cloud";
}
export const LICENSED_APPS: LicensedApp[] = ["stock", "sales", "finance", "people"];
export const APP_MODULES: Record<LicensedApp, { key: string; label: string }[]> = {
  stock: [{ key: "counts", label: "Stok sayımı" }, { key: "multi_warehouse", label: "Çoklu depo & transfer" }, { key: "labels", label: "Barkod & raf etiketleri" }, { key: "purchase_suggestions", label: "Satın alma önerileri" }],
  sales: [{ key: "pos", label: "POS satış" }, { key: "documents", label: "Faturalar & irsaliye" }, { key: "returns", label: "Kısmi iade yönetimi" }],
  finance: [{ key: "partners", label: "Cari hesaplar & ekstre" }, { key: "cash_bank", label: "Kasa & banka" }, { key: "payments", label: "Tahsilat & ödeme" }, { key: "instruments", label: "Çek & senet" }, { key: "vade_tracking", label: "Vade takibi" }, { key: "reports", label: "Kâr & zarar" }],
  people: [{ key: "staff", label: "Personel kartları" }, { key: "salaries", label: "Maaş / avans / prim ödemeleri" }, { key: "self_service", label: "Çalışan portalı" }],
};
export const CLOUD_MODULES: { key: string; label: string }[] = [];
export const ALL_MODULES = Object.values(APP_MODULES).flat().map(m => m.key);
export const MODULE_PATHS: Record<string, string> = {
  "/pos": "pos", "/faturalar": "documents", "/irsaliyeler": "documents", "/sayim": "counts", "/depolar": "multi_warehouse", "/etiketler": "labels", "/satin-alma-onerisi": "purchase_suggestions", "/cariler": "partners", "/kasa-banka": "cash_bank", "/tahsilatlar": "payments", "/cek-senet": "instruments", "/vade-takibi": "vade_tracking", "/raporlar": "reports", "/personel": "staff", "/hesabim": "self_service",
};
export const PLAN_TEMPLATES: { id: string; name: string; apps: LicensedApp[]; modules: string[]; max_products: number; max_users: number }[] = [
  { id: "full", name: "Tam erişim", apps: LICENSED_APPS, modules: ALL_MODULES, max_products: 500, max_users: 3 },
  { id: "starter", name: "Başlangıç", apps: ["stock"], modules: ["counts", "labels"], max_products: 500, max_users: 2 },
  { id: "growth", name: "İşletme", apps: ["stock", "sales", "finance"], modules: ALL_MODULES.filter(m => !APP_MODULES.people.some(p => p.key === m)), max_products: 2500, max_users: 5 },
  { id: "enterprise", name: "Kurumsal", apps: LICENSED_APPS, modules: ALL_MODULES, max_products: 20000, max_users: 25 },
];
export function appLicensed(app: AppId, apps: string[] | null | undefined) { return app === "cloud" || !!apps?.includes(app); }
export function moduleLicensed(module: string, apps: string[] | null | undefined, modules: string[] | null | undefined) {
  const app = LICENSED_APPS.find(a => APP_MODULES[a].some(m => m.key === module));
  return !!app && appLicensed(app, apps) && !!modules?.includes(module);
}
export function pageLicensed(path: string, apps: string[] | null | undefined, modules: string[] | null | undefined) {
  const module = Object.entries(MODULE_PATHS).find(([p]) => path === p || path.startsWith(p + "/"))?.[1];
  return appLicensed(appForPath(path), apps) && (!module || moduleLicensed(module, apps, modules));
}
