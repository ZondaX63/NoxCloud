import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/AppShell";
import { EmptyState } from "@/components/PageHeader";
import { useCompanyId } from "@/lib/company";
import { dateTime, errMsg, newOperationKey, qty } from "@/lib/format";
import { mainWarehouseQuantity } from "@/lib/warehouses";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const Route = createFileRoute("/depolar")({
  head: () => ({
    meta: [
      { title: "Depolar & Transfer | Nox Cloud" },
      { name: "description", content: "Şube ve araç depolarını tanımlayın, depolar arası stok transferi yapın." },
      { property: "og:title", content: "Depolar & Transfer | Nox Cloud" },
      { property: "og:description", content: "Çoklu depo stok dağılımı ve transfer geçmişi." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => <AppShell title="Depolar & Transfer"><Page /></AppShell>,
});

const MAIN = "main";

function Page() {
  const cid = useCompanyId();
  const qc = useQueryClient();
  const [name, setName] = useState("");
  const [term, setTerm] = useState("");
  const [product, setProduct] = useState<{ id: string; name: string; sku: string; quantity: number } | null>(null);
  const [from, setFrom] = useState(MAIN);
  const [to, setTo] = useState("");
  const [amount, setAmount] = useState("");
  const [opKey, setOpKey] = useState(newOperationKey);
  const [busy, setBusy] = useState(false);

  const data = useQuery({
    queryKey: ["warehouses", cid],
    queryFn: async () => {
      const [w, t] = await Promise.all([
        supabase.from("warehouses").select("*").eq("company_id", cid).order("name"),
        supabase.from("warehouse_transfers").select("*, products(name, sku)").eq("company_id", cid).order("created_at", { ascending: false }).limit(50),
      ]);
      if (w.error || t.error) throw w.error || t.error;
      return { warehouses: w.data, transfers: t.data };
    },
  });
  const found = useQuery({
    queryKey: ["wh-product-search", cid, term],
    enabled: term.trim().length >= 2,
    queryFn: async () => (await supabase.rpc("search_products", { _company_id: cid, _q: term.trim() }).limit(8)).data ?? [],
  });
  const dist = useQuery({
    queryKey: ["wh-stock", product?.id],
    enabled: !!product,
    queryFn: async () => {
      const { data, error } = await supabase.from("warehouse_stock").select("warehouse_id, quantity").eq("product_id", product!.id);
      if (error) throw error;
      return data;
    },
  });
  const whName = (id: string | null) => (id ? data.data?.warehouses.find((w) => w.id === id)?.name ?? "?" : "Ana depo");

  async function addWarehouse() {
    const { error } = await supabase.from("warehouses").insert({ company_id: cid, name: name.trim() });
    if (error) { toast.error(errMsg(error)); return; }
    setName("");
    qc.invalidateQueries({ queryKey: ["warehouses", cid] });
  }
  async function transfer() {
    if (!product) return undefined;
    setBusy(true);
    const { error } = await supabase.rpc("warehouse_transfer", {
      _product_id: product.id, _from: from === MAIN ? null : from, _to: to === MAIN ? null : to,
      _quantity: Number(amount.replace(",", ".")), _description: "", _operation_key: opKey,
    } as never);
    setBusy(false);
    if (error) { toast.error(errMsg(error)); return; }
    toast.success("Transfer kaydedildi");
    setAmount(""); setOpKey(newOperationKey());
    qc.invalidateQueries({ queryKey: ["warehouses", cid] });
    qc.invalidateQueries({ queryKey: ["wh-stock", product.id] });
  }

  const warehouses = data.data?.warehouses ?? [];
  const mainQty = product ? mainWarehouseQuantity(product.quantity, dist.data ?? []) : 0;

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <section className="space-y-3 rounded-xl border bg-card p-4">
        <h2 className="font-semibold">Depolar</h2>
        <p className="text-sm text-muted-foreground">Ana depo her zaman vardır; satış ve alışlar ana depodan düşer/eklenir. Diğer depolara transferle stok ayırırsınız.</p>
        <div className="flex gap-2">
          <Input placeholder="Yeni depo adı (ör. Şube, Araç 1)" value={name} onChange={(e) => setName(e.target.value)} />
          <Button disabled={!name.trim()} onClick={addWarehouse}>Ekle</Button>
        </div>
        <ul className="divide-y text-sm">
          <li className="py-2 font-medium">Ana depo</li>
          {warehouses.map((w) => <li key={w.id} className="py-2">{w.name}</li>)}
        </ul>
      </section>

      <section className="space-y-3 rounded-xl border bg-card p-4">
        <h2 className="font-semibold">Depolar arası transfer</h2>
        <Label htmlFor="wh-q">Ürün ara</Label>
        <Input id="wh-q" placeholder="Ad, SKU, barkod veya OEM" value={term} onChange={(e) => { setTerm(e.target.value); setProduct(null); }} />
        {!product && !!found.data?.length && (
          <ul className="max-h-48 overflow-auto rounded-md border text-sm">
            {found.data.map((p) => (
              <li key={p.id}><button className="w-full px-3 py-2 text-left hover:bg-muted" onClick={() => { setProduct({ id: p.id, name: p.name, sku: p.sku, quantity: Number(p.quantity) }); setTerm(p.name); }}>{p.name} <span className="font-mono text-xs text-muted-foreground">{p.sku}</span></button></li>
            ))}
          </ul>
        )}
        {product && (
          <>
            <div className="rounded-md bg-muted p-3 text-sm">
              <div>Toplam stok: <span className="num">{qty(product.quantity)}</span></div>
              <div>Ana depo: <span className="num">{qty(mainQty)}</span></div>
              {(dist.data ?? []).filter((d) => Number(d.quantity) > 0).map((d) => <div key={d.warehouse_id}>{whName(d.warehouse_id)}: <span className="num">{qty(d.quantity)}</span></div>)}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div><Label>Kaynak</Label><Select value={from} onValueChange={setFrom}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value={MAIN}>Ana depo</SelectItem>{warehouses.map((w) => <SelectItem key={w.id} value={w.id}>{w.name}</SelectItem>)}</SelectContent></Select></div>
              <div><Label>Hedef</Label><Select value={to} onValueChange={setTo}><SelectTrigger><SelectValue placeholder="Seçin" /></SelectTrigger><SelectContent><SelectItem value={MAIN}>Ana depo</SelectItem>{warehouses.map((w) => <SelectItem key={w.id} value={w.id}>{w.name}</SelectItem>)}</SelectContent></Select></div>
            </div>
            <Label htmlFor="wh-amt">Miktar</Label>
            <Input id="wh-amt" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
            <Button disabled={busy || !to || to === from || !(Number(amount.replace(",", ".")) > 0)} onClick={transfer}>Transferi kaydet</Button>
          </>
        )}
      </section>

      <section className="space-y-3 rounded-xl border bg-card p-4 lg:col-span-2">
        <h2 className="font-semibold">Son transferler</h2>
        {!data.data?.transfers.length ? <EmptyState title="Henüz transfer yok" description="Bir ürün seçip depolar arası transfer yaptığınızda burada görünür." /> : (
          <Table>
            <TableHeader><TableRow><TableHead>Tarih</TableHead><TableHead>Ürün</TableHead><TableHead>Kaynak → Hedef</TableHead><TableHead className="text-right">Miktar</TableHead></TableRow></TableHeader>
            <TableBody>
              {data.data.transfers.map((t) => (
                <TableRow key={t.id}><TableCell className="text-xs">{dateTime(t.created_at)}</TableCell><TableCell className="text-sm">{t.products?.name}</TableCell><TableCell className="text-sm">{whName(t.from_warehouse_id)} → {whName(t.to_warehouse_id)}</TableCell><TableCell className="num text-right">{qty(t.quantity)}</TableCell></TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </section>
    </div>
  );
}
