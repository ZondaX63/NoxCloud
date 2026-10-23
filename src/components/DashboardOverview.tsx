import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid } from "recharts";
import { companyRows } from "@/lib/operations";
import { supabase } from "@/integrations/supabase/client";
import { useCompanyId } from "@/lib/company";
import { dateTime, errMsg, money, qty } from "@/lib/format";

export function DashboardOverview() {
  const cid = useCompanyId();
  const q = useQuery({ queryKey: ["dashboard-overview", cid], queryFn: async () => {
    const activeCount = async (table: "products" | "business_partners") => { const { count, error } = await supabase.from(table).select("id", { count: "exact", head: true }).eq("company_id", cid).eq("is_active", true); if (error) throw error; return count ?? 0; };
    const [documents, activeProducts, activePartners] = await Promise.all([companyRows("documents", cid), activeCount("products"), activeCount("business_partners")]);
    const valid = documents.filter(d => !["cancelled", "draft", "rejected"].includes(d.status));
    const sales = valid.filter(d => ["sale_invoice", "pos_sale", "sales_return"].includes(d.type));
    const now = new Date(); const today = now.toISOString().slice(0, 10); const month = today.slice(0, 7);
    const amount = (d: typeof documents[number]) => Number(d.grand_total) * (d.type === "sales_return" ? -1 : 1);
    const chart = Array.from({ length: 6 }, (_, i) => { const date = new Date(now.getFullYear(), now.getMonth() - 5 + i, 1); const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`; return { month: date.toLocaleDateString("tr-TR", { month: "short" }), total: sales.filter(d => d.doc_date.startsWith(key)).reduce((s, d) => s + amount(d), 0) }; });
    return { activeProducts, activePartners, today: sales.filter(d => d.doc_date.startsWith(today)).reduce((s,d) => s + amount(d), 0), month: sales.filter(d => d.doc_date.startsWith(month)).reduce((s,d) => s + amount(d), 0), chart, recent: valid.filter(d => d.type === "pos_sale").sort((a,b) => b.created_at.localeCompare(a.created_at)).slice(0, 6) };
  } });
  if (q.error) return <p role="alert" className="text-destructive">{errMsg(q.error)}</p>;
  return <div className="space-y-6"><div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{[["Bugünkü satış", money(q.data?.today)], ["Bu ay satış", money(q.data?.month)], ["Aktif ürün", String(q.data?.activeProducts ?? 0)], ["Aktif cari", String(q.data?.activePartners ?? 0)]].map(([label,value]) => <div key={label} className="rounded-lg border bg-card p-5"><div className="text-xs text-muted-foreground">{label}</div><div className="num mt-2 text-2xl font-semibold">{q.isLoading ? "…" : value}</div></div>)}</div><section className="grid gap-6 lg:grid-cols-[2fr_1fr]"><div className="min-w-0"><h2 className="mb-4 font-semibold">Son 6 ay satış</h2><div className="h-64 w-full"><ResponsiveContainer width="100%" height="100%"><BarChart data={q.data?.chart ?? []}><CartesianGrid stroke="var(--border)" vertical={false} /><XAxis dataKey="month" stroke="var(--muted-foreground)" fontSize={12}/><YAxis stroke="var(--muted-foreground)" fontSize={11} tickFormatter={v => qty(v)}/><Tooltip formatter={v => money(Number(v))} contentStyle={{ background: "var(--popover)", borderColor: "var(--border)", color: "var(--foreground)" }}/><Bar dataKey="total" name="Satış" fill="var(--accent)" radius={[4,4,0,0]} /></BarChart></ResponsiveContainer></div></div><div><h2 className="mb-4 font-semibold">Son POS satışları</h2>{q.data?.recent.map(d => <Link key={d.id} to="/faturalar/$id" params={{ id: d.id }} className="flex justify-between gap-3 border-b py-3 text-sm"><div>{d.doc_number}<div className="text-xs text-muted-foreground">{dateTime(d.doc_date)}</div></div><span className="num">{money(d.grand_total)}</span></Link>)}{!q.isLoading && !q.data?.recent.length && <p className="text-sm text-muted-foreground">Henüz POS satışı yok.</p>}</div></section></div>;
}