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
async function pages<T>(build: (off: number) => PromiseLike<{ data: T[] | null; error: unknown }>): Promise<T[]> {
  const out: T[] = [];
  for (let off = 0; ; off += 1000) { const { data, error } = await build(off); if (error) throw error; out.push(...(data ?? [])); if ((data ?? []).length < 1000) break; }
  return out;
}
const pct = (a: number, b: number) => (b ? `%${((a / b) * 100).toFixed(1)}` : "—");
function Breakdown({ title, rows, total }: { title: string; rows: [string, number][]; total: number }) {
  return <div className="rounded-xl border bg-card p-5"><h3 className="mb-3 font-semibold">{title}</h3>{rows.length === 0 ? <p className="text-sm text-muted-foreground">Kayıt yok.</p> : <ul className="space-y-2">{rows.map(([l, v]) => <li key={l} className="text-sm"><div className="flex justify-between gap-3"><span className="truncate">{l}</span><span className="num">{money(v)} <span className="text-xs text-muted-foreground">{pct(v, total)}</span></span></div><div className="mt-1 h-1.5 rounded bg-muted"><div className="h-1.5 rounded bg-accent" style={{ width: `${total ? Math.min(100, Math.abs(v / total) * 100) : 0}%` }} /></div></li>)}</ul>}</div>;
}
function Page() {
  const cid = useCompanyId(); const { role } = useCompany(); const today = new Date().toISOString().slice(0, 10); const [from, setFrom] = useState(today.slice(0, 8) + "01"); const [to, setTo] = useState(today);
  const allowed = role === "owner" || role === "admin";
  const q = useQuery({ enabled: allowed, queryKey: ["profit", cid, from, to], queryFn: async () => { const { data, error } = await supabase.rpc("profit_report", { _company_id: cid, _from: from, _to: to }); if (error) throw error; return data as any; } });
  const end = new Date(new Date(to).getTime() + 86400000).toISOString().slice(0, 10);
  const detail = useQuery({ enabled: allowed, queryKey: ["profit-detail", cid, from, to], queryFn: async () => {
    const docs = await pages<any>(off => supabase.from("documents").select("id,type,subtotal,status,business_partners(name)").eq("company_id", cid).in("type", ["sale_invoice", "pos_sale", "sales_return"]).not("status", "in", "(cancelled,draft,rejected)").gte("doc_date", from).lt("doc_date", end).order("id").range(off, off + 999));
    const txs = await pages<any>(off => supabase.from("account_transactions").select("id,amount,description").eq("company_id", cid).eq("type", "expense").neq("status", "cancelled").gte("transaction_date", from).lt("transaction_date", end).order("id").range(off, off + 999));
    const staff = await pages<any>(off => supabase.from("employee_payments").select("id,amount,kind,transaction_id").eq("company_id", cid).neq("status", "cancelled").gte("payment_date", from).lt("payment_date", end).order("id").range(off, off + 999));
    const channel = new Map<string, number>(); const customers = new Map<string, number>();
    for (const d of docs) { const v = Number(d.subtotal) * (d.type === "sales_return" ? -1 : 1); const ch = d.type === "pos_sale" ? "Perakende (POS)" : d.type === "sale_invoice" ? "Faturalı satış" : "İadeler"; channel.set(ch, (channel.get(ch) ?? 0) + v); const c = d.business_partners?.name ?? "Perakende müşteri"; customers.set(c, (customers.get(c) ?? 0) + v); }
    const KIND: Record<string, string> = { salary: "Maaş", advance: "Avans", bonus: "Prim" };
    const expenses = new Map<string, number>(); const staffIds = new Set<string>(staff.map(p => p.transaction_id));
    for (const p of staff) { const k = `Personel · ${KIND[p.kind] ?? p.kind}`; expenses.set(k, (expenses.get(k) ?? 0) + Number(p.amount)); }
    const staffTotal = staff.reduce((s, p) => s + Number(p.amount), 0);
    for (const t of txs) { if (staffIds.has(t.id)) continue; const k = (t.description || "Açıklamasız gider").trim().slice(0, 40); expenses.set(k, (expenses.get(k) ?? 0) + Number(t.amount)); }
    const sort = (m: Map<string, number>, n = 10) => [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, n);
    return { channel: sort(channel), customers: sort(customers), expenses: sort(expenses, 12), staffTotal };
  } });
  if (!allowed) return <p className="text-muted-foreground">Bu raporu yalnızca şirket sahibi ve yöneticiler görebilir.</p>;
  const d = q.data;
  return <div className="space-y-4"><div className="flex gap-3"><Input aria-label="Başlangıç" type="date" value={from} onChange={e => setFrom(e.target.value)} /><Input aria-label="Bitiş" type="date" value={to} onChange={e => setTo(e.target.value)} /></div>{(q.error || detail.error) && <p role="alert" className="text-destructive">{errMsg(q.error || detail.error)}</p>}{d && <div className="grid gap-4 md:grid-cols-3 lg:grid-cols-6">{[["Net satış (KDV hariç)", money(d.sales)], ["Satılan malın maliyeti", money(d.costs)], ["Brüt kâr", money(Number(d.sales) - Number(d.costs))], ["Giderler", money(d.expenses)], ["Tahmini kâr", money(d.profit)], ["Brüt marj / Markup", `${pct(Number(d.sales) - Number(d.costs), Number(d.sales))} / ${pct(Number(d.sales) - Number(d.costs), Number(d.costs))}`]].map(([l, v]) => <div key={l} className="rounded-xl border bg-card p-5"><div className="text-sm text-muted-foreground">{l}</div><div className="num mt-2 text-xl font-semibold">{v}</div></div>)}</div>}{detail.data && <div className="grid gap-4 lg:grid-cols-3"><Breakdown title="Gelir: satış kanalı" rows={detail.data.channel} total={Number(d?.sales ?? 0)} /><Breakdown title="Gelir: en çok satış yapılan cariler" rows={detail.data.customers} total={Number(d?.sales ?? 0)} /><Breakdown title="Gider: nereye gitti?" rows={detail.data.expenses} total={detail.data.expenses.reduce((s, [, v]) => s + v, 0)} /></div>}{d?.missing_cost_lines > 0 && <p className="text-sm text-warning">{d.missing_cost_lines} eski satış satırında maliyet kaydı yok; kâr bu satırlarda eksik olabilir.</p>}<p className="text-sm text-muted-foreground">Giderler kasa çıkışı açıklamasına göre gruplanır; personel ödemeleri ayrıca gösterilir. Bu rapor yönetim amaçlı tahmindir; yasal muhasebe kaydı yerine geçmez.</p></div>;
}
