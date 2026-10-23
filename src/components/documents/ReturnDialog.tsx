import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { errMsg, money, newOperationKey, qty } from "@/lib/format";
import { returnableQuantities } from "@/lib/returns";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

type Item = { id: string; product_id: string; quantity: number; unit_price: number; product_name_snapshot: string | null; product_unit_snapshot: string | null };

/** Orijinal faturaya bağlı, satır bazında (kısmi) iade sihirbazı. */
export function ReturnDialog({ doc, onClose }: { doc: { id: string; type: string; doc_number: string; document_items: Item[] }; onClose: () => void }) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [opKey] = useState(newOperationKey);
  const [amounts, setAmounts] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const returnType = doc.type === "purchase_invoice" ? "purchase_return" : "sales_return";
  const prior = useQuery({
    queryKey: ["returns-of", doc.id],
    queryFn: async () => {
      const { data, error } = await supabase.from("documents").select("document_items(product_id, quantity)").eq("source_document_id", doc.id).eq("type", returnType).neq("status", "cancelled");
      if (error) throw error;
      return (data ?? []).flatMap((d) => d.document_items);
    },
  });
  const left = returnableQuantities(doc.document_items, prior.data ?? []);

  async function submit() {
    const lines = Object.entries(amounts).map(([item_id, v]) => ({ item_id, quantity: Number(v.replace(",", ".")) })).filter((l) => l.quantity > 0);
    if (!lines.length) { toast.error("En az bir satırda iade miktarı girin"); return; }
    const over = lines.find((l) => l.quantity > (left[l.item_id] ?? 0));
    if (over) { toast.error("İade miktarı kalan miktarı aşıyor"); return; }
    setBusy(true);
    const { data, error } = await supabase.rpc("document_return_create", { _source_id: doc.id, _lines: lines, _operation_key: opKey });
    setBusy(false);
    if (error) { toast.error(errMsg(error)); return; }
    toast.success("İade belgesi oluşturuldu; stok ve cari güncellendi");
    qc.invalidateQueries();
    onClose();
    navigate({ to: "/faturalar/$id", params: { id: data as string } });
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{doc.doc_number} için iade</DialogTitle>
          <DialogDescription>Fiyat, iskonto ve KDV orijinal faturadan alınır. Her satırda en fazla kalan miktar iade edilebilir.</DialogDescription>
        </DialogHeader>
        <div className="max-h-[60vh] overflow-auto">
          <Table>
            <TableHeader><TableRow><TableHead>Ürün</TableHead><TableHead className="text-right">Satılan</TableHead><TableHead className="text-right">Kalan</TableHead><TableHead className="text-right">Birim</TableHead><TableHead className="w-28">İade</TableHead></TableRow></TableHeader>
            <TableBody>
              {doc.document_items.map((it) => (
                <TableRow key={it.id}>
                  <TableCell className="text-sm">{it.product_name_snapshot}</TableCell>
                  <TableCell className="num text-right">{qty(it.quantity)}</TableCell>
                  <TableCell className="num text-right">{qty(left[it.id] ?? 0)}</TableCell>
                  <TableCell className="num text-right">{money(it.unit_price)}</TableCell>
                  <TableCell>
                    <Input inputMode="decimal" aria-label={`${it.product_name_snapshot} iade miktarı`} disabled={!left[it.id]} value={amounts[it.id] ?? ""} onChange={(e) => setAmounts({ ...amounts, [it.id]: e.target.value })} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => setAmounts(Object.fromEntries(Object.entries(left).map(([k, v]) => [k, String(v)])))}>Tümünü iade et</Button>
          <Button disabled={busy || prior.isLoading} onClick={submit}>İade belgesini oluştur</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
