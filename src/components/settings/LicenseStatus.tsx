import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { dateTime, errMsg, money } from "@/lib/format";
import { daysLeft } from "@/lib/platform";
import { APPS, APP_MODULES, LICENSED_APPS } from "@/lib/apps";
import { Progress } from "@/components/ui/progress";

export const MODULE_LABELS: Record<string, string> = { pos: "POS satış", documents: "Faturalar & irsaliye", instruments: "Çek & senet", reports: "Kâr & zarar", staff: "Personel", counts: "Stok sayımı" };

export function LicenseStatus({ companyId }: { companyId: string }) {
  const q = useQuery({
    queryKey: ["license", companyId],
    queryFn: async () => {
      const [l, p, m, pay] = await Promise.all([
        supabase.from("tenant_licenses").select("*").eq("company_id", companyId).maybeSingle(),
        supabase.from("products").select("id", { count: "exact", head: true }).eq("company_id", companyId),
        supabase.from("company_members").select("id", { count: "exact", head: true }).eq("company_id", companyId).eq("is_platform_guest", false),
        supabase.from("license_payments").select("*").eq("company_id", companyId).order("paid_at", { ascending: false }),
      ]);
      if (l.error || p.error || m.error) throw l.error || p.error || m.error;
      return { license: l.data, products: p.count ?? 0, users: m.count ?? 0, payments: pay.data ?? [] };
    },
  });
  if (q.error) return <p className="text-destructive">{errMsg(q.error)}</p>;
  if (!q.data) return <p>Yükleniyor…</p>;
  const { license: l, products, users, payments } = q.data;
  if (!l) return <p>Lisans kaydı bulunamadı.</p>;
  const left = daysLeft(l.expires_at);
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
      <div><div className="mb-2 text-sm font-medium">Uygulamalar & modüller</div><div className="grid gap-3 sm:grid-cols-3">{LICENSED_APPS.map((a) => { const on = l.apps.includes(a); const app = APPS.find((x) => x.id === a)!; return (
        <div key={a} className={`rounded-md border p-3 ${on ? "border-primary/50 bg-primary/5" : "opacity-60"}`}>
          <div className="flex items-center justify-between"><span className="font-semibold">{app.name}</span><span className={`text-[10px] font-semibold uppercase ${on ? "text-primary" : "text-muted-foreground"}`}>{on ? "Aktif" : "Pakette yok"}</span></div>
          <div className="text-xs text-muted-foreground">{app.tagline}</div>
          <ul className="mt-2 space-y-0.5 text-xs">{APP_MODULES[a].map((m) => <li key={m.key} className={on && l.modules.includes(m.key) ? "" : "text-muted-foreground line-through"}>{m.label}</li>)}</ul>
        </div>); })}</div></div>
      {left !== null && left <= 30 && <p className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">{left <= 0 ? "Lisans süreniz doldu; yeni ürün ve kullanıcı eklenemez." : `Lisansınızın bitmesine ${left} gün kaldı.`}</p>}
      <div><div className="mb-2 text-sm font-medium">Ödeme geçmişi</div>{payments.length === 0 ? <p className="text-sm text-muted-foreground">Kayıtlı ödeme yok.</p> : <table className="w-full text-sm"><tbody>{payments.map((x) => <tr key={x.id} className="border-b"><td className="num py-1">{x.paid_at}</td><td className="num text-right">{money(x.amount)}</td><td className="text-right text-muted-foreground">{x.extended_days ? `+${x.extended_days} gün` : ""}</td></tr>)}</tbody></table>}</div>
      <p className="text-sm text-muted-foreground">Paket ve limit değişiklikleri platform yöneticisi tarafından yapılır.</p>
    </div>
  );
}
