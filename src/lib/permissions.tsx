import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useLicenseModules } from "@/lib/license";
import { useCompany } from "@/lib/company";

type Op = "view" | "create" | "edit" | "delete" | "action";
/** Her sayfa için CRUD ayrımı: Görüntüle (okuma) / Ekle-Düzenle / İptal-Sil / özel işlem. */
export const PERMISSION_GROUPS: { label: string; items: { key: string; label: string; op: Op }[] }[] = [
  { label: "Ürünler", items: [{ key: "products.view", label: "Görüntüle", op: "view" }, { key: "products.edit", label: "Ekle / düzenle", op: "edit" }] },
  { label: "Cari hesaplar", items: [{ key: "partners.view", label: "Görüntüle", op: "view" }, { key: "partners.edit", label: "Ekle / düzenle", op: "edit" }, { key: "partners.opening", label: "Açılış bakiyesi", op: "action" }, { key: "partners.transfer", label: "Virman / mahsup", op: "action" }] },
  { label: "Faturalar & irsaliye", items: [{ key: "documents.view", label: "Görüntüle", op: "view" }, { key: "documents.create", label: "Oluştur", op: "create" }, { key: "documents.cancel", label: "İptal et", op: "delete" }] },
  { label: "POS satış", items: [{ key: "pos.sell", label: "Satış yapabilir", op: "create" }] },
  { label: "Tahsilat & ödeme", items: [{ key: "payments.view", label: "Görüntüle", op: "view" }, { key: "payments.manage", label: "Tahsilat / ödeme al", op: "create" }] },
  { label: "Kasa & banka", items: [{ key: "cash.view", label: "Görüntüle", op: "view" }, { key: "cash.manage", label: "Giriş / çıkış / virman", op: "create" }, { key: "cash.cancel", label: "Hareket iptal et", op: "delete" }] },
  { label: "Çek & senet", items: [{ key: "instruments.view", label: "Görüntüle", op: "view" }, { key: "instruments.manage", label: "Ekle / yönet", op: "edit" }] },
  { label: "Stok sayımı & depolar", items: [{ key: "counts.view", label: "Görüntüle", op: "view" }, { key: "counts.post", label: "Sayım onayla / transfer", op: "create" }] },
  { label: "Personel", items: [{ key: "staff.view", label: "Görüntüle", op: "view" }, { key: "staff.manage", label: "Ekle / düzenle / sil", op: "edit" }, { key: "staff.salary.view", label: "Maaş & IBAN görüntüle", op: "action" }, { key: "staff.salary.pay", label: "Maaş / avans öde (kasa yetkisi de gerekir)", op: "action" }] },
  { label: "Kâr & zarar", items: [{ key: "reports.view", label: "Raporu görüntüle", op: "view" }] },
  { label: "Yönetim", items: [{ key: "members.view", label: "Kullanıcıları görüntüle", op: "view" }] },
];

export const ALL_PERMISSIONS: string[] = PERMISSION_GROUPS.flatMap((g) => g.items.map((i) => i.key));
export const VIEW_PERMISSIONS: string[] = PERMISSION_GROUPS.flatMap((g) => g.items.filter((i) => i.op === "view").map((i) => i.key));
export const MEMBER_DEFAULTS = ["pos.sell", "documents.view", "documents.create", "payments.view", "payments.manage", "counts.view", "counts.post", "products.view", "products.edit", "partners.view", "partners.edit"];
export function defaultPermissions(role: "owner" | "admin" | "member") { return role === "member" ? MEMBER_DEFAULTS : ALL_PERMISSIONS; }

/** Hazır yetki grupları — seçildikten sonra kutucuklarla serbestçe düzenlenebilir. */
export const PERMISSION_PRESETS: { id: string; label: string; role: "admin" | "member"; permissions: string[] }[] = [
  { id: "readonly", label: "Sadece görüntüleme / Denetçi", role: "member", permissions: VIEW_PERMISSIONS },
  { id: "cashier", label: "Kasiyer / Tezgâhtar", role: "member", permissions: ["pos.sell", "products.view", "partners.view"] },
  { id: "warehouse", label: "Depocu / Stok görevlisi", role: "member", permissions: ["counts.view", "counts.post", "products.view", "products.edit", "documents.view"] },
  { id: "sales", label: "Plasiyer / Satış temsilcisi", role: "member", permissions: ["pos.sell", "products.view", "partners.view", "partners.edit", "documents.view", "documents.create", "payments.view", "payments.manage"] },
  { id: "accounting", label: "Ön muhasebe / Finans", role: "member", permissions: ["products.view", "partners.view", "partners.edit", "partners.opening", "partners.transfer", "documents.view", "documents.create", "documents.cancel", "payments.view", "payments.manage", "cash.view", "cash.manage", "cash.cancel", "instruments.view", "instruments.manage"] },
  { id: "manager", label: "Mağaza müdürü", role: "admin", permissions: ALL_PERMISSIONS },
];
export function matchPreset(perms: string[]) {
  const s = [...perms].sort().join(); return PERMISSION_PRESETS.find((p) => [...p.permissions].sort().join() === s);
}

/** Sayfa → görüntüleme yetkisi. Aynı gruptaki yazma yetkisi görüntülemeyi de kapsar. */
export const PAGE_PERMISSIONS: Record<string, string> = {
  "/urunler": "products.view", "/cariler": "partners.view",
  "/pos": "pos.sell", "/faturalar": "documents.view", "/irsaliyeler": "documents.view", "/tahsilatlar": "payments.view", "/vade-takibi": "payments.view",
  "/kasa-banka": "cash.view", "/cek-senet": "instruments.view", "/raporlar": "reports.view", "/personel": "staff.view",
  "/sayim": "counts.view", "/depolar": "counts.view", "/kullanicilar": "members.view",
};
/** Bir yetki, aynı gruptaki herhangi bir yetkiyle görüntülemeyi sağlar (ör. cash.manage → cash.view). */
export function hasPermission(perms: string[] | undefined, key: string) {
  if (!perms) return false;
  if (perms.includes(key)) return true;
  const g = PERMISSION_GROUPS.find((x) => x.items.some((i) => i.key === key));
  return !!g && g.items.find((i) => i.key === key)?.op === "view" && g.items.some((i) => perms.includes(i.key));
}
export function pageAllowed(path: string, perms: string[] | undefined) {
  const need = Object.entries(PAGE_PERMISSIONS).find(([p]) => path === p || path.startsWith(p + "/"))?.[1];
  return !need || !perms || hasPermission(perms, need);
}

export function usePermissions() {
  const { companyId } = useCompany();
  const { hasModule } = useLicenseModules();
  const q = useQuery({ queryKey: ["my-permissions", companyId], enabled: !!companyId, queryFn: async () => {
    const { data, error } = await supabase.rpc("my_company_permissions", { _company_id: companyId! });
    if (error) throw error; return (data ?? []) as string[];
  } });
  const moduleFor: Record<string,string> = { "pos.sell":"pos", "payments.manage":"payments", "cash.manage":"cash_bank", "cash.cancel":"cash_bank", "instruments.view":"instruments", "instruments.manage":"instruments", "staff.view":"staff", "staff.manage":"staff", "staff.salary.view":"salaries", "staff.salary.pay":"salaries", "reports.view":"reports" };
  const permissions=q.data?.filter(p => !moduleFor[p] || hasModule(moduleFor[p] ?? ""));
  return { permissions, loading:q.isLoading, can:(p:string)=>!!permissions?.includes(p) };
}

/** Yetki yoksa içeriği gizler (yazma butonları için). */
export function Can({ perm, children }: { perm: string; children: React.ReactNode }) {
  const { can, permissions } = usePermissions();
  return !permissions || !can(perm) ? null : children;
}
