import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Bell, Moon, Sun } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useCompanyId } from "@/lib/company";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { RatesBar } from "@/components/RatesBar";

export function WorkspaceTools() {
  const cid = useCompanyId();
  const [dark, setDark] = useState(false);
  useEffect(() => { const value = localStorage.getItem("noxstock.theme") === "dark"; setDark(value); document.documentElement.classList.toggle("dark", value); }, []);
  const alerts = useQuery({ queryKey: ["workspace-alerts", cid], refetchInterval: 60000, queryFn: async () => {
    const [products, documents, instruments, tasks] = await Promise.all([
      supabase.from("products").select("id,name,quantity,critical_stock_level").eq("company_id", cid).eq("is_active", true).gt("critical_stock_level", 0),
      supabase.from("documents").select("id,doc_number,due_date").eq("company_id", cid).in("status", ["approved", "partially_paid"]).lt("due_date", new Date().toISOString()),
      supabase.from("payment_instruments").select("id,due_date").eq("company_id", cid).eq("status", "pending").lt("due_date", new Date().toISOString().slice(0,10)),
      supabase.from("partner_notes").select("id,body,due_date").eq("company_id", cid).eq("kind", "task").eq("done", false).lte("due_date", new Date().toISOString().slice(0,10)).limit(50),
    ]);
    if (products.error || documents.error || instruments.error || tasks.error) throw products.error || documents.error || instruments.error || tasks.error;
    return { stock: products.data.filter(p => Number(p.quantity) <= Number(p.critical_stock_level)), overdue: documents.data, instruments: instruments.data, tasks: tasks.data };
  } });
  const count = (alerts.data?.stock.length ?? 0) + (alerts.data?.overdue.length ?? 0) + (alerts.data?.instruments.length ?? 0) + (alerts.data?.tasks.length ?? 0);
  return <div className="flex items-center gap-1">
    <span className="mr-2 text-xs font-medium text-muted-foreground">TR</span>
    <Button size="icon" variant="ghost" aria-label={dark ? "Açık tema" : "Koyu tema"} title={dark ? "Açık tema" : "Koyu tema"} onClick={() => { const next = !dark; setDark(next); localStorage.setItem("noxstock.theme", next ? "dark" : "light"); document.documentElement.classList.toggle("dark", next); }}>{dark ? <Sun className="size-4" /> : <Moon className="size-4" />}</Button>
    <Popover><PopoverTrigger asChild><Button size="icon" variant="ghost" title="Bildirimler" aria-label={`Bildirimler (${count})`} className="relative"><Bell className="size-4" />{count > 0 && <span className="absolute right-0 top-0 rounded-full bg-destructive px-1 text-[10px] text-destructive-foreground">{count}</span>}</Button></PopoverTrigger><PopoverContent align="end" className="w-80 max-w-[90vw] space-y-3"><h2 className="font-semibold">Bildirimler</h2>{alerts.isLoading ? <p>Yükleniyor…</p> : alerts.error ? <p className="text-destructive">Bildirimler alınamadı.</p> : count === 0 ? <p className="text-sm text-muted-foreground">Yeni bildirim yok.</p> : <><Link to="/urunler" className="block text-sm">Kritik stok: {alerts.data?.stock.length}</Link><Link to="/tahsilatlar" className="block text-sm">Vadesi geçen belgeler: {alerts.data?.overdue.length}</Link><Link to="/cek-senet" className="block text-sm">Vadesi geçen çek / senet: {alerts.data?.instruments.length}</Link>{alerts.data?.stock.slice(0, 5).map(p => <p key={p.id} className="text-xs text-muted-foreground">{p.name} · {p.quantity}</p>)}</>}</PopoverContent></Popover>
  </div>;
}

export function WorkspaceRates() { return <div className="border-b px-4 py-2 print:hidden md:px-6"><RatesBar /></div>; }