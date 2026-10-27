import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useCompany } from "@/lib/company";

export const PERMISSION_GROUPS = [
  { label: "POS satış", items: [{ key: "pos.sell", label: "Satış yapabilir" }] },
  { label: "Faturalar & irsaliye", items: [{ key: "documents.view", label: "Görüntüle" }, { key: "documents.create", label: "Oluştur" }, { key: "documents.cancel", label: "İptal et" }] },
  { label: "Tahsilat & ödeme", items: [{ key: "payments.manage", label: "Tahsilat / ödeme al" }] },
  { label: "Kasa & banka", items: [{ key: "cash.manage", label: "Giriş / çıkış / virman" }, { key: "cash.cancel", label: "Hareket iptal et" }] },
  { label: "Çek & senet", items: [{ key: "instruments.manage", label: "Görüntüle ve yönet" }] },
  { label: "Kâr & zarar", items: [{ key: "reports.view", label: "Raporu görüntüle" }] },
  { label: "Personel", items: [{ key: "staff.manage", label: "Görüntüle ve yönet" }] },
  { label: "Stok sayımı", items: [{ key: "counts.post", label: "Sayım onayla" }] },
  { label: "Ürünler", items: [{ key: "products.edit", label: "Ekle / düzenle" }] },
  { label: "Cari hesaplar", items: [{ key: "partners.edit", label: "Ekle / düzenle" }, { key: "partners.opening", label: "Açılış bakiyesi" }, { key: "partners.transfer", label: "Virman / mahsup" }] },
  { label: "Yönetim", items: [{ key: "members.view", label: "Kullanıcıları görüntüle" }] },
] as const;

export const ALL_PERMISSIONS: string[] = PERMISSION_GROUPS.flatMap((g) => g.items.map((i) => i.key));
export const MEMBER_DEFAULTS = ["pos.sell", "documents.view", "documents.create", "payments.manage", "counts.post", "products.edit", "partners.edit"];
export function defaultPermissions(role: "owner" | "admin" | "member") { return role === "member" ? MEMBER_DEFAULTS : ALL_PERMISSIONS; }

/** Hazır yetki grupları — seçildikten sonra kutucuklarla serbestçe düzenlenebilir. */
export const PERMISSION_PRESETS: { id: string; label: string; role: "admin" | "member"; permissions: string[] }[] = [
  { id: "cashier", label: "Kasiyer / Tezgâhtar", role: "member", permissions: ["pos.sell"] },
  { id: "warehouse", label: "Depocu / Stok görevlisi", role: "member", permissions: ["counts.post", "products.edit", "documents.view"] },
  { id: "sales", label: "Plasiyer / Satış temsilcisi", role: "member", permissions: ["pos.sell", "documents.view", "documents.create", "payments.manage", "partners.edit"] },
  { id: "accounting", label: "Ön muhasebe / Finans", role: "member", permissions: ["documents.view", "documents.create", "documents.cancel", "payments.manage", "cash.manage", "cash.cancel", "instruments.manage", "partners.edit", "partners.opening", "partners.transfer"] },
  { id: "manager", label: "Mağaza müdürü", role: "admin", permissions: ALL_PERMISSIONS },
];
export function matchPreset(perms: string[]) {
  const s = [...perms].sort().join(); return PERMISSION_PRESETS.find((p) => [...p.permissions].sort().join() === s);
}

/** Sayfa → gereken yetki. Listede olmayan sayfalar tüm üyelere açıktır. */
export const PAGE_PERMISSIONS: Record<string, string> = {
  "/pos": "pos.sell", "/faturalar": "documents.view", "/irsaliyeler": "documents.view", "/tahsilatlar": "payments.manage", "/vade-takibi": "payments.manage",
  "/kasa-banka": "cash.manage", "/cek-senet": "instruments.manage", "/raporlar": "reports.view", "/personel": "staff.manage",
  "/sayim": "counts.post", "/depolar": "counts.post", "/kullanicilar": "members.view",
};
export function pageAllowed(path: string, perms: string[] | undefined) {
  const need = Object.entries(PAGE_PERMISSIONS).find(([p]) => path === p || path.startsWith(p + "/"))?.[1];
  return !need || !perms || perms.includes(need);
}

export function usePermissions() {
  const { companyId } = useCompany();
  const q = useQuery({ queryKey: ["my-permissions", companyId], enabled: !!companyId, queryFn: async () => {
    const { data, error } = await supabase.rpc("my_company_permissions", { _company_id: companyId! });
    if (error) throw error; return (data ?? []) as string[];
  } });
  return { permissions: q.data, loading: q.isLoading, can: (p: string) => !!q.data?.includes(p) };
}
