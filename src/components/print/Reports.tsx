import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useCompanyId } from "@/lib/company";
import { TX_INFLOW, TX_TYPE_LABEL, money, qty } from "@/lib/format";
import { Input } from "@/components/ui/input";
import { PrintFooter, PrintHeader, PrintModal, PrintSignatures, usePrintCompany } from "@/components/print/PrintParts";

/** Kasa gün sonu raporu: seçilen gün hesap bazında giriş/çıkış ve hareket dökümü. */
export function CashDayReport({ onClose }: { onClose: () => void }) {
  const cid = useCompanyId();
  const co = usePrintCompany();
  const [day, setDay] = useState(() => new Date().toISOString().slice(0, 10));
  const q = useQuery({
    queryKey: ["cash-day-report", cid, day],
    queryFn: async () => {
      const next = new Date(new Date(day).getTime() + 86400000).toISOString().slice(0, 10);
      const rows: { id: string; type: string; amount: number; transaction_date: string; description: string | null; account_id: string; accounts: { name: string } | null }[] = [];
      for (let off = 0; ; off += 1000) {
        const { data, error } = await supabase.from("account_transactions").select("id,type,amount,transaction_date,description,account_id,accounts!account_transactions_account_id_fkey(name)")
          .eq("company_id", cid).neq("status", "cancelled").neq("type", "reversal").gte("transaction_date", day).lt("transaction_date", next).order("transaction_date").order("id").range(off, off + 999);
        if (error) throw error;
        rows.push(...data.map((r) => ({ ...r, amount: Number(r.amount) })));
        if (data.length < 1000) break;
      }
      const { data: accounts, error } = await supabase.from("accounts").select("id,name,balance,currency").eq("company_id", cid).eq("is_active", true).order("name");
      if (error) throw error;
      return { rows, accounts };
    },
  });
  const by = new Map<string, { inflow: number; outflow: number }>();
  for (const r of q.data?.rows ?? []) { const c = by.get(r.account_id) ?? { inflow: 0, outflow: 0 }; if (TX_INFLOW.has(r.type)) c.inflow += r.amount; else c.outflow += r.amount; by.set(r.account_id, c); }
  const tin = [...by.values()].reduce((s, v) => s + v.inflow, 0), tout = [...by.values()].reduce((s, v) => s + v.outflow, 0);
  return <PrintModal title="Kasa gün sonu raporu" onClose={onClose}>
    <div className="print:hidden"><Input aria-label="Rapor günü" type="date" className="w-44" value={day} onChange={(e) => setDay(e.target.value)} /></div>
    <div className="print-doc space-y-4">
      <PrintHeader company={co} title="Kasa Gün Sonu Raporu" meta={[["Rapor günü", new Date(day).toLocaleDateString("tr-TR")]]} />
      <table className="print-table w-full text-xs"><thead><tr className="bg-primary text-primary-foreground"><th className="p-2 text-left">Kasa / Banka</th><th className="p-2 text-right">Gün girişi</th><th className="p-2 text-right">Gün çıkışı</th><th className="p-2 text-right">Gün neti</th><th className="p-2 text-right">Güncel bakiye</th></tr></thead>
        <tbody>{q.data?.accounts.map((a) => { const v = by.get(a.id) ?? { inflow: 0, outflow: 0 }; return <tr key={a.id} className="border-b"><td className="p-2">{a.name}</td><td className="num p-2 text-right">{money(v.inflow, a.currency)}</td><td className="num p-2 text-right">{money(v.outflow, a.currency)}</td><td className="num p-2 text-right">{money(v.inflow - v.outflow, a.currency)}</td><td className="num p-2 text-right">{money(a.balance, a.currency)}</td></tr>; })}
          <tr className="font-semibold"><td className="p-2">Toplam</td><td className="num p-2 text-right">{money(tin)}</td><td className="num p-2 text-right">{money(tout)}</td><td className="num p-2 text-right">{money(tin - tout)}</td><td /></tr></tbody></table>
      <h3 className="font-semibold">Hareket dökümü</h3>
      <table className="print-table w-full text-xs"><thead><tr className="border-b text-muted-foreground"><th className="p-1 text-left">Saat</th><th className="p-1 text-left">Hesap</th><th className="p-1 text-left">İşlem</th><th className="p-1 text-left">Açıklama</th><th className="p-1 text-right">Giriş</th><th className="p-1 text-right">Çıkış</th></tr></thead>
        <tbody>{q.data?.rows.map((r) => { const i = TX_INFLOW.has(r.type); return <tr key={r.id} className="border-b"><td className="num p-1">{new Date(r.transaction_date).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" })}</td><td className="p-1">{r.accounts?.name}</td><td className="p-1">{TX_TYPE_LABEL[r.type] ?? r.type}</td><td className="p-1">{r.description}</td><td className="num p-1 text-right">{i ? money(r.amount) : ""}</td><td className="num p-1 text-right">{i ? "" : money(r.amount)}</td></tr>; })}
          {q.data?.rows.length === 0 && <tr><td colSpan={6} className="p-3 text-center text-muted-foreground">Bu gün hareket yok.</td></tr>}</tbody></table>
      <PrintSignatures labels={["Kasa Sorumlusu", "Kontrol Eden"]} />
      <PrintFooter />
    </div>
  </PrintModal>;
}

/** Stok sayım fark tutanağı. */
export function CountReport({ name, date, rows, onClose }: { name: string; date: string; rows: { id: string; product: string; expected: number; counted: number }[]; onClose: () => void }) {
  const co = usePrintCompany();
  return <PrintModal title="Sayım fark tutanağı" onClose={onClose}>
    <div className="print-doc space-y-4">
      <PrintHeader company={co} title="Stok Sayım Tutanağı" number={name} meta={[["Sayım tarihi", new Date(date).toLocaleDateString("tr-TR")], ["Kalem", String(rows.length)]]} />
      <table className="print-table w-full text-xs"><thead><tr className="bg-primary text-primary-foreground"><th className="w-8 p-2 text-left">#</th><th className="p-2 text-left">Ürün</th><th className="p-2 text-right">Kayıtlı</th><th className="p-2 text-right">Sayılan</th><th className="p-2 text-right">Fark</th></tr></thead>
        <tbody>{rows.map((r, i) => { const d = r.counted - r.expected; return <tr key={r.id} className="border-b even:bg-muted/50"><td className="num p-2">{i + 1}</td><td className="p-2">{r.product}</td><td className="num p-2 text-right">{qty(r.expected)}</td><td className="num p-2 text-right">{qty(r.counted)}</td><td className={`num p-2 text-right font-medium ${d < 0 ? "text-destructive" : ""}`}>{d > 0 ? "+" : ""}{qty(d)}</td></tr>; })}</tbody></table>
      <p className="text-xs">Yukarıdaki sayım sonuçları tarafımızca yerinde tespit edilmiş olup işbu tutanak birlikte imza altına alınmıştır.</p>
      <PrintSignatures labels={["Sayımı Yapan", "Kontrol Eden", "Onaylayan"]} />
      <PrintFooter />
    </div>
  </PrintModal>;
}
