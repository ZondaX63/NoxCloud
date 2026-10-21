import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { dateTime, errMsg } from "@/lib/format";
import { Progress } from "@/components/ui/progress";

export const MODULE_LABELS: Record<string, string> = { pos: "POS satış", documents: "Faturalar & irsaliye", instruments: "Çek & senet", reports: "Kâr & zarar", staff: "Personel", counts: "Stok sayımı" };

export function LicenseStatus({ companyId }: { companyId: string }) {
  const q = useQuery({
    queryKey: ["license", companyId],
    queryFn: async () => {
      const [l, p, m] = await Promise.all([
        supabase.from("tenant_licenses").select("*").eq("company_id", companyId).maybeSingle(),
        supabase.from("products").select("id", { count: "exact", head: true }).eq("company_id", companyId),
        supabase.from("company_members").select("id", { count: "exact", head: true }).eq("company_id", companyId),
      ]);
      if (l.error || p.error || m.error) throw l.error || p.error || m.error;
      return { license: l.data, products: p.count ?? 0, users: m.count ?? 0 };
    },
  });
  if (q.error) return <p className="text-destructive">{errMsg(q.error)}</p>;
  if (!q.data) return <p>Yükleniyor…</p>;
  const { license: l, products, users } = q.data;
  if (!l) return <p>Lisans kaydı bulunamadı.</p>;
  const expired = l.expires_at && new Date(l.expires_at) < new Date();
  return (
    <div className="max-w-3xl space-y-5 py-4">
      <div className="flex flex-wrap items-end justify-between gap-3 rounded-md border p-4">
        <div><div className="text-xs text-muted-foreground">Paket</div><div className="text-xl font-semibold">{l.plan}</div></div>
        <div className="text-right"><div className="text-xs text-muted-foreground">Geçerlilik</div><div className={expired ? "font-semibold text-destructive" : "font-medium"}>{l.expires_at ? `${dateTime(l.expires_at)}${expired ? " · süresi doldu" : ""}` : "Süresiz"}</div></div>
      </div>
      {[["Ürün", products, l.max_products], ["Kullanıcı", users, l.max_users]].map(([label, used, max]) => (
        <div key={label as string} className="space-y-1">
          <div className="flex justify-between text-sm"><span>{label} kotası</span><span className="num">{used} / {max}</span></div>
          <Progress value={Math.min(100, (Number(used) / Number(max)) * 100)} />
        </div>
      ))}
      <div><div className="mb-2 text-sm font-medium">Modüller</div><div className="flex flex-wrap gap-2">{Object.entries(MODULE_LABELS).map(([k, v]) => <span key={k} className={`rounded-full border px-3 py-1 text-xs ${l.modules.includes(k) ? "border-primary bg-primary/10" : "text-muted-foreground line-through"}`}>{v}</span>)}</div></div>
      <p className="text-sm text-muted-foreground">Paket ve limit değişiklikleri platform yöneticisi tarafından yapılır.</p>
    </div>
  );
}
