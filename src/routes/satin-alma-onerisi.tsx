import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/AppShell";
import { EmptyState } from "@/components/PageHeader";
import { useCompanyId } from "@/lib/company";
import { errMsg, qty } from "@/lib/format";
import { companyRows } from "@/lib/operations";
import { MAX_SANE_CRITICAL, purchaseSuggestions } from "@/lib/insights";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const Route = createFileRoute("/satin-alma-onerisi")({
  head: () => ({
    meta: [
      { title: "Satın Alma Önerisi | Nox Cloud" },
      { name: "description", content: "Kritik stok ve son 90 günlük satış hızına göre önerilen satın alma miktarları." },
      { property: "og:title", content: "Satın Alma Önerisi | Nox Cloud" },
      { property: "og:description", content: "Kritik stok ve satış hızına göre tedarikçi bazlı sipariş listesi." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => <AppShell title="Kritik Stok & Satın Alma Önerisi"><Page /></AppShell>,
});

const PERIOD = 90;

function Page() {
  const cid = useCompanyId();
  const [cover, setCover] = useState(30);
  const q = useQuery({
    queryKey: ["purchase-suggest", cid],
    queryFn: async () => {
      const since = new Date(Date.now() - PERIOD * 86400000).toISOString();
      const [products, suppliers, partners] = await Promise.all([
        companyRows("products", cid),
        supabase.from("product_suppliers").select("product_id, business_partner_id, last_purchase_price").eq("company_id", cid).limit(10000),
        companyRows("business_partners", cid),
      ]);
      if (suppliers.error) throw suppliers.error;
      const sold = new Map<string, number>();
      for (let offset = 0; ; offset += 1000) {
        const { data, error } = await supabase.from("stock_movements").select("product_id, quantity").eq("company_id", cid).in("type", ["sales_invoice", "pos_sale"]).gte("movement_date", since).order("id").range(offset, offset + 999);
        if (error) throw error;
        for (const m of data) sold.set(m.product_id, (sold.get(m.product_id) ?? 0) + Math.abs(Number(m.quantity)));
        if (data.length < 1000) break;
      }
      return { products, suppliers: suppliers.data, partners, sold };
    },
  });
  const list = useMemo(() => (q.data ? purchaseSuggestions(q.data.products, q.data.sold, PERIOD, cover) : []), [q.data, cover]);
  if (q.error) return <p role="alert" className="text-destructive">{errMsg(q.error)}</p>;
  if (!q.data) return <p className="text-muted-foreground">Yükleniyor…</p>;
  const prod = (id: string) => q.data.products.find((p) => p.id === id);
  const supplier = (id: string) => {
    const s = q.data.suppliers.find((x) => x.product_id === id);
    return s ? q.data.partners.find((p) => p.id === s.business_partner_id)?.name ?? "—" : "Tedarikçi atanmamış";
  };
  const zero = q.data.products.filter((p) => p.is_active && Number(p.quantity) <= 0).length;
  const bad = q.data.products.filter((p) => Number(p.critical_stock_level) > MAX_SANE_CRITICAL);
  const rows = list.map((s) => ({ ...s, p: prod(s.productId)!, supplier: supplier(s.productId) })).sort((a, b) => a.supplier.localeCompare(b.supplier, "tr"));

  function exportCsv() {
    const lines = [["Tedarikçi", "SKU", "Ürün", "Stok", "Kritik", `Son ${PERIOD} gün satış`, "Önerilen"].join(";"), ...rows.map((r) => [r.supplier, r.p.sku, r.p.name, r.stock, r.critical, r.sold, r.suggested].map((v) => `"${String(v).replace(/"/g, '""')}"`).join(";"))];
    const url = URL.createObjectURL(new Blob(["\ufeff" + lines.join("\n")], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a"); a.href = url; a.download = "satin-alma-onerisi.csv"; a.click(); URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <Kpi label="Öneri listesindeki ürün" value={rows.length} />
        <Kpi label="Sıfır / eksi stoklu ürün" value={zero} />
        <Kpi label="Toplam önerilen adet" value={rows.reduce((s, r) => s + r.suggested, 0)} />
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <label className="text-sm">Kapsama süresi (gün)<Input type="number" min={7} max={180} className="mt-1 w-32" value={cover} onChange={(e) => setCover(Math.max(1, Number(e.target.value) || 30))} /></label>
        <Button variant="outline" disabled={!rows.length} onClick={exportCsv}>Excel'e aktar (CSV)</Button>
      </div>
      {bad.length > 0 && <p role="alert" className="rounded-lg border border-warning/40 bg-warning/10 p-3 text-sm">{bad.length} üründe kritik stok seviyesi hatalı görünüyor (ör. {bad.slice(0, 3).map((p) => p.sku).join(", ")}); bu ürünler öneriye katılmadı. Ürün kartından düzeltebilirsiniz.</p>}
      {rows.length === 0 ? <EmptyState title="Şu an satın alma gerektiren ürün yok" description="Kritik stok seviyesinin altına düşen veya hızlı satılan ürünler burada listelenir." /> : (
        <div className="overflow-x-auto rounded-xl border bg-card"><Table><TableHeader><TableRow><TableHead>Tedarikçi</TableHead><TableHead>Ürün</TableHead><TableHead className="text-right">Stok</TableHead><TableHead className="text-right">Kritik</TableHead><TableHead className="text-right">{PERIOD} gün satış</TableHead><TableHead className="text-right">Önerilen</TableHead></TableRow></TableHeader><TableBody>
          {rows.map((r) => (
            <TableRow key={r.productId}><TableCell className="text-sm">{r.supplier}</TableCell><TableCell><div className="font-medium">{r.p.name}</div><div className="num text-xs text-muted-foreground">{r.p.sku}</div></TableCell>
              <TableCell className={`num text-right ${r.stock <= 0 ? "text-destructive" : ""}`}>{qty(r.stock)}</TableCell><TableCell className="num text-right">{qty(r.critical)}</TableCell><TableCell className="num text-right">{qty(r.sold)}</TableCell><TableCell className="num text-right font-semibold">{qty(r.suggested)}</TableCell></TableRow>
          ))}
        </TableBody></Table></div>
      )}
      <p className="text-sm text-muted-foreground">Öneri = en az kritik seviyenin iki katı veya son {PERIOD} günlük satış hızıyla {cover} günü karşılayacak miktar; mevcut stok düşülür. Tahmindir, sipariş vermeden önce kontrol edin.</p>
    </div>
  );
}

function Kpi({ label, value }: { label: string; value: number }) {
  return <div className="rounded-xl border bg-card p-4"><div className="text-sm text-muted-foreground">{label}</div><div className="num mt-1 text-2xl font-semibold">{value.toLocaleString("tr-TR")}</div></div>;
}
