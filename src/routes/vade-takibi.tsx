import { useMemo } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/AppShell";
import { EmptyState } from "@/components/PageHeader";
import { PartnerName } from "@/components/partners/Partner360Drawer";
import { useCompanyId } from "@/lib/company";
import { financeHead } from "@/lib/finance";
import { errMsg, money } from "@/lib/format";
import { companyRows } from "@/lib/operations";
import { agingReport, BUCKETS, type AgingRow } from "@/lib/insights";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const Route = createFileRoute("/vade-takibi")({
  head: () => financeHead("Vade Takibi", "Alacak ve borç yaşlandırma, vadesi geçen belgeler ve yaklaşan çek/senet vadeleri."),
  component: () => <AppShell title="Vade Takibi & Yaşlandırma"><Page /></AppShell>,
});

function Page() {
  const cid = useCompanyId();
  const q = useQuery({
    queryKey: ["aging", cid],
    queryFn: async () => {
      const [docs, partners, inst] = await Promise.all([
        companyRows("documents", cid),
        companyRows("business_partners", cid),
        supabase.from("payment_instruments").select("id, kind, direction, reference, amount, due_date, status").eq("company_id", cid).eq("status", "pending").order("due_date").limit(200),
      ]);
      if (inst.error) throw inst.error;
      return { docs, partners, instruments: inst.data };
    },
  });
  const rows = useMemo(() => (q.data ? agingReport(q.data.docs) : []), [q.data]);
  if (q.error) return <p role="alert" className="text-destructive">{errMsg(q.error)}</p>;
  if (!q.data) return <p className="text-muted-foreground">Yükleniyor…</p>;
  const name = (id: string) => q.data.partners.find((p) => p.id === id)?.name ?? "—";
  const today = new Date().toISOString().slice(0, 10);
  const soon = new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);
  return (
    <div className="space-y-8">
      <Section title="Alacaklar (müşteriden tahsil edilecek)" rows={rows.filter((r) => r.side === "receivable")} name={name} />
      <Section title="Borçlar (tedarikçiye ödenecek)" rows={rows.filter((r) => r.side === "payable")} name={name} />
      <section className="space-y-2">
        <h2 className="font-semibold">Bekleyen çek & senetler</h2>
        {q.data.instruments.length === 0 ? <EmptyState title="Bekleyen çek veya senet yok" /> : (
          <div className="rounded-xl border bg-card"><Table><TableHeader><TableRow><TableHead>Belge</TableHead><TableHead>Vade</TableHead><TableHead>Durum</TableHead><TableHead className="text-right">Tutar</TableHead></TableRow></TableHeader><TableBody>
            {q.data.instruments.map((i) => (
              <TableRow key={i.id}><TableCell>{i.kind === "cheque" ? "Çek" : "Senet"} {i.reference}</TableCell><TableCell>{new Date(i.due_date).toLocaleDateString("tr-TR")}</TableCell>
                <TableCell className={i.due_date < today ? "text-destructive" : i.due_date <= soon ? "text-warning" : ""}>{i.due_date < today ? "Vadesi geçti" : i.due_date <= soon ? "14 gün içinde" : "İleri vade"}</TableCell>
                <TableCell className="num text-right">{money(i.amount)}</TableCell></TableRow>
            ))}
          </TableBody></Table></div>
        )}
      </section>
      <p className="text-sm text-muted-foreground">Vade tarihi olmayan belgeler belge tarihine göre yaşlandırılır. Tutarlar onaylı belgelerin kalan (ödenmemiş) kısmıdır.</p>
    </div>
  );
}

function Section({ title, rows, name }: { title: string; rows: AgingRow[]; name: (id: string) => string }) {
  const totals = BUCKETS.map((_, i) => rows.reduce((s, r) => s + (r.buckets[i] ?? 0), 0));
  return (
    <section className="space-y-2">
      <h2 className="font-semibold">{title}</h2>
      {rows.length === 0 ? <EmptyState title="Açık bakiye yok" /> : (
        <div className="overflow-x-auto rounded-xl border bg-card"><Table><TableHeader><TableRow><TableHead>Cari</TableHead>{BUCKETS.map((b) => <TableHead key={b} className="text-right">{b}</TableHead>)}<TableHead className="text-right">Toplam</TableHead></TableRow></TableHeader><TableBody>
          {rows.map((r) => (
            <TableRow key={r.partnerId}><TableCell><PartnerName id={r.partnerId} name={name(r.partnerId)} /></TableCell>
              {r.buckets.map((v, i) => <TableCell key={i} className={`num text-right ${i >= 3 && v > 0 ? "text-destructive" : ""}`}>{v ? money(v) : "—"}</TableCell>)}
              <TableCell className="num text-right font-semibold">{money(r.total)}</TableCell></TableRow>
          ))}
          <TableRow className="font-semibold"><TableCell>Toplam</TableCell>{totals.map((v, i) => <TableCell key={i} className="num text-right">{money(v)}</TableCell>)}<TableCell className="num text-right">{money(totals.reduce((a, b) => a + b, 0))}</TableCell></TableRow>
        </TableBody></Table></div>
      )}
    </section>
  );
}
