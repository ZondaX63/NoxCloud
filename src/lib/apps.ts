/** Nox Cloud uygulama ailesi: her sayfa tek bir uygulamaya aittir (veri sahipliği sınırları). */
export type AppId = "cloud" | "stock" | "sales" | "finance";

export const APPS: { id: AppId; name: string; tagline: string; home: string; paths: string[] }[] = [
  { id: "cloud", name: "Nox Cloud", tagline: "Platform & yönetim", home: "/", paths: ["/", "/kullanicilar", "/personel", "/ayarlar"] },
  { id: "stock", name: "NoxStock", tagline: "Stok & depo", home: "/urunler", paths: ["/urunler", "/stok-hareketleri", "/sayim", "/depolar", "/etiketler", "/satin-alma-onerisi"] },
  { id: "sales", name: "NoxSales", tagline: "Satış & POS", home: "/pos", paths: ["/pos", "/faturalar", "/irsaliyeler"] },
  { id: "finance", name: "NoxFinance", tagline: "Cari & finans", home: "/cariler", paths: ["/cariler", "/kasa-banka", "/tahsilatlar", "/cek-senet", "/vade-takibi", "/raporlar"] },
];

export function appForPath(path: string): AppId {
  for (const a of APPS) {
    if (a.paths.some((p) => (p === "/" ? path === "/" : path === p || path.startsWith(p + "/")))) return a.id;
  }
  return "cloud";
}
