import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/AppShell";
import { useCompany, useCompanyId } from "@/lib/company";
import { financeHead } from "@/lib/finance";
import { errMsg, money } from "@/lib/format";
import { Input } from "@/components/ui/input";

export const Route = createFileRoute("/raporlar")({ head: () => financeHead("Kâr & Zarar", "Satış, satılan malın maliyeti ve giderlerle tahmini kâr raporu."), component: () => <AppShell title="Kâr & Zarar"><Page /></AppShell> });
function Page() {
  const cid = useCompanyId(); const { role } = useCompany(); const today = new Date().toISOString().slice(0, 10); const [from, setFrom] = useState(today.slice(0, 8) + "01"); const [to, setTo] = useState(today);
  const q = useQuery({ enabled: role === "owner" || role === "admin", queryKey: ["profit", cid, from, to], queryFn: async () => { const { data, error } = await supabase.rpc("profit_report", { _company_id: cid, _from: from, _to: to }); if (error) throw error; return data as any; } });
  if (role === "member") return <p className="text-muted-foreground">Bu raporu yalnızca şirket sahibi ve yöneticiler görebilir.</p>;
  return <div className="space-y-4"><div className="flex gap-3"><Input aria-label="Başlangıç" type="date" value={from} onChange={e => setFrom(e.target.value)} /><Input aria-label="Bitiş" type="date" value={to} onChange={e => setTo(e.target.value)} /></div>{q.error && <p role="alert" className="text-destructive">{errMsg(q.error)}</p>}{q.data && <div className="grid gap-4 md:grid-cols-4">{[["Net satış", q.data.sales], ["Satılan malın maliyeti", q.data.costs], ["Giderler", q.data.expenses], ["Tahmini kâr", q.data.profit]].map(([l, v]) => <div key={l} className="rounded-xl border bg-card p-5"><div className="text-sm text-muted-foreground">{l}</div><div className="num mt-2 text-2xl font-semibold">{money(v)}</div></div>)}</div>}{q.data?.missing_cost_lines > 0 && <p className="text-sm text-warning">{q.data.missing_cost_lines} eski satış satırında maliyet kaydı yok; kâr bu satırlarda eksik olabilir.</p>}<p className="text-sm text-muted-foreground">Bu rapor yönetim amaçlı tahmindir; yasal muhasebe kaydı yerine geçmez.</p></div>;
}