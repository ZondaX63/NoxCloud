import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import type { Tables } from "@/integrations/supabase/types";
import { DOC_TYPE_LABEL, calcTotals, dateTime, money, qty } from "@/lib/format";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

const SALES = ["sale_invoice", "pos_sale", "sales_return"];
const PURCHASES = ["purchase_invoice", "purchase_return"];
const RETURNS = ["sales_return", "purchase_return"];

export function PartnerItemHistory({ docs, items, from, to }: { docs: Tables<"documents">[]; items: Tables<"document_items">[]; from: string; to: string }) {
  const [kind, setKind] = useState("all");
  const [search, setSearch] = useState("");
  const rows = useMemo(() => {
    const byId = new Map(docs.filter((d) => !["draft", "cancelled", "rejected"].includes(d.status) && [...SALES, ...PURCHASES].includes(d.type)).map((d) => [d.id, d]));
    const s = search.trim().toLocaleLowerCase("tr");
    return items.flatMap((i) => {
      const d = byId.get(i.document_id);
      if (!d) return [];
      if (kind === "sales" && !SALES.includes(d.type)) return [];
      if (kind === "purchases" && !PURCHASES.includes(d.type)) return [];
      const day = d.doc_date.slice(0, 10);
      if ((from && day < from) || (to && day > to)) return [];
      if (s && !`${i.product_name_snapshot ?? ""} ${i.product_sku_snapshot ?? ""}`.toLocaleLowerCase("tr").includes(s)) return [];
      const sign = RETURNS.includes(d.type) ? -1 : 1;
      const totals = calcTotals([{ quantity: Number(i.quantity), unit_price: Number(i.unit_price), discount_rate: Number(i.discount_rate), discount_rate2: Number(i.discount_rate2), discount_rate3: Number(i.discount_rate3), discount_rate4: Number(i.discount_rate4), vat_rate: Number(i.vat_rate) }]);
      const net = totals.subtotal - totals.discount;
      return [{ i, d, sign, net }];
    }).sort((a, b) => b.d.doc_date.localeCompare(a.d.doc_date));
  }, [docs, items, kind, search, from, to]);
  const totalQty = rows.reduce((s, r) => s + r.sign * Number(r.i.quantity), 0);
  const totalNet = rows.reduce((s, r) => s + r.sign * r.net, 0);
  const totalGross = rows.reduce((s, r) => s + r.sign * Number(r.i.total), 0);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3 print:hidden">
        <Select value={kind} onValueChange={setKind}><SelectTrigger className="w-44"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">Satış ve alış</SelectItem><SelectItem value="sales">Yalnız satışlar</SelectItem><SelectItem value="purchases">Yalnız alışlar</SelectItem></SelectContent></Select>
        <Input aria-label="Ürün ara" className="w-64" placeholder="Ürün adı veya stok kodu" value={search} onChange={(e) => setSearch(e.target.value)} />
        <span className="text-xs text-muted-foreground">Tarih aralığı yukarıdaki filtreyi kullanır.</span>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        {[["Kalem", String(rows.length)], ["Net miktar", qty(totalQty)], ["KDV hariç / dahil", `${money(totalNet)} / ${money(totalGross)}`]].map(([l, v]) => <div key={l} className="rounded-md border p-3"><div className="text-xs text-muted-foreground">{l}</div><div className="num font-semibold">{v}</div></div>)}
      </div>
      <Table>
        <TableHeader><TableRow><TableHead>Tarih</TableHead><TableHead>Belge</TableHead><TableHead>Ürün</TableHead><TableHead className="text-right">Miktar</TableHead><TableHead className="text-right">Birim fiyat</TableHead><TableHead className="text-right">İsk.</TableHead><TableHead className="text-right">Net</TableHead></TableRow></TableHeader>
        <TableBody>
          {rows.length === 0 && <TableRow><TableCell colSpan={7} className="text-center text-muted-foreground">Kayıt yok</TableCell></TableRow>}
          {rows.map(({ i, d, sign, net }) => (
            <TableRow key={i.id}>
              <TableCell className="whitespace-nowrap">{dateTime(d.doc_date)}</TableCell>
              <TableCell><Link to="/faturalar/$id" params={{ id: d.id }} className="num underline">{d.doc_number}</Link><div className="text-xs text-muted-foreground">{DOC_TYPE_LABEL[d.type]}</div></TableCell>
              <TableCell>{i.product_name_snapshot}<div className="num text-xs text-muted-foreground">{i.product_sku_snapshot}</div></TableCell>
              <TableCell className="num text-right">{qty(sign * Number(i.quantity))} {i.product_unit_snapshot}</TableCell>
              <TableCell className="num text-right">{money(i.unit_price)}</TableCell>
              <TableCell className="num text-right">{[i.discount_rate, i.discount_rate2, i.discount_rate3, i.discount_rate4].map((rate) => `%${Number(rate)}`).join(" / ")}</TableCell>
              <TableCell className="num text-right">{money(sign * net)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
