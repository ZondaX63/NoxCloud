import { useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Printer, XCircle } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/AppShell";
import { PaymentDialog } from "@/components/PaymentDialog";
import { ReturnDialog } from "@/components/documents/ReturnDialog";
import { useCompany } from "@/lib/company";
import { DOC_STATUS_LABEL, DOC_TYPE_LABEL, dateTime, errMsg, money, qty, newOperationKey } from "@/lib/format";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const Route = createFileRoute("/faturalar_/$id")({
  head: () => ({
    meta: [
      { title: "Belge Detayı | Nox Cloud" },
      { name: "description", content: "Fatura ve belge detayı, kalemler ve yazdırma." },
      { property: "og:title", content: "Belge Detayı | Nox Cloud" },
      { property: "og:description", content: "Fatura ve belge detayı, kalemler ve yazdırma." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: DocDetailRoute,
});

function DocDetailRoute() {
  return (
    <AppShell
      title="Belge Detayı"
      actions={
        <>
          <Button variant="ghost" asChild><Link to="/faturalar"><ArrowLeft className="mr-1 h-4 w-4" />Listeye dön</Link></Button>
          <Button variant="outline" onClick={() => window.print()}><Printer className="mr-1 h-4 w-4" />Yazdır / PDF</Button>
        </>
      }
    >
      <DocDetail />
    </AppShell>
  );
}

function DocDetail() {
  const { id } = Route.useParams();
  const { companyName, role, companyId } = useCompany();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [cancelOpen, setCancelOpen] = useState(false);
  const [payOpen, setPayOpen] = useState(false);
  const [returnOpen, setReturnOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [deliveryOpen,setDeliveryOpen]=useState(false);
  const [recipient,setRecipient]=useState("");
  const [address,setAddress]=useState("");
  const [deliveryDate,setDeliveryDate]=useState(new Date().toISOString().slice(0,10));
  const [operationKey,setOperationKey]=useState(newOperationKey);
  const settings=useQuery({queryKey:["print-settings",companyId],enabled:!!companyId,queryFn:async()=>{if(!companyId)return null;const {data,error}=await supabase.from("company_settings").select("*").eq("company_id",companyId).maybeSingle();if(error)throw error;return data;}});
  const delivery=useQuery({queryKey:["document-delivery",id],queryFn:async()=>{const {data,error}=await supabase.from("delivery_notes").select("id,number").eq("document_id",id).maybeSingle();if(error)throw error;return data;}});
  async function convert(target:"sale_order"|"sale_invoice"|"purchase_invoice"){setBusy(true);const {data,error}=await supabase.rpc("document_convert",{_source_id:id,_target_type:target,_operation_key:operationKey});setBusy(false);if(error){toast.error(errMsg(error));return;}qc.invalidateQueries();setOperationKey(newOperationKey());navigate({to:"/faturalar/$id",params:{id:data}});}
  async function makeDelivery(){setBusy(true);const {error}=await supabase.rpc("delivery_note_create",{_document_id:id,_recipient:recipient,_address:address,_date:deliveryDate,_description:"",_operation_key:operationKey});setBusy(false);if(error){toast.error(errMsg(error));return;}toast.success("İrsaliye oluşturuldu");setDeliveryOpen(false);qc.invalidateQueries();}

  const doc = useQuery({
    queryKey: ["document", id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("documents")
        .select("*, business_partners(name, tax_number, tax_office, address, phone), document_items(*), companies(name, tax_number, tax_office)")
        .eq("id", id)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  async function cancel() {
    setBusy(true);
    const { error } = await supabase.rpc("document_cancel", { _document_id: id, _reason: reason });
    setBusy(false);
    if (error) { toast.error(errMsg(error)); return; }
    toast.success("Belge iptal edildi; stok ve cari etkisi geri alındı");
    setCancelOpen(false);
    qc.invalidateQueries();
  }

  if (doc.isLoading) return <p className="text-muted-foreground">Yükleniyor…</p>;
  const d = doc.data;
  if (!d) return <p className="text-muted-foreground">Belge bulunamadı.</p>;
  const p = d.business_partners;
  const c = d.companies;
  const canCancel = d.status !== "cancelled" && Number(d.paid_amount) === 0 && (role === "owner" || role === "admin");

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <div className="flex flex-wrap gap-2 print:hidden">{d.status==="approved"&&d.type==="offer"&&<><Button disabled={busy} variant="outline" onClick={()=>convert("sale_order")}>Siparişe dönüştür</Button><Button disabled={busy} onClick={()=>convert("sale_invoice")}>Faturaya dönüştür</Button></>}{d.status==="approved"&&["sale_order","purchase_order"].includes(d.type)&&<Button disabled={busy} onClick={()=>convert(d.type==="purchase_order"?"purchase_invoice":"sale_invoice")}>Faturaya dönüştür</Button>}{["sale_invoice","purchase_invoice"].includes(d.type)&&!["draft","cancelled"].includes(d.status)&&(delivery.data?<Button asChild variant="outline"><Link to="/irsaliyeler">İrsaliye: {delivery.data.number}</Link></Button>:<Button variant="outline" onClick={()=>{setOperationKey(newOperationKey());setRecipient(p?.name??"");setAddress(p?.address??"");setDeliveryOpen(true);}}>İrsaliye oluştur</Button>)}{["sale_invoice","purchase_invoice","pos_sale"].includes(d.type)&&!["draft","cancelled"].includes(d.status)&&d.business_partner_id&&<Button variant="outline" onClick={()=>setReturnOpen(true)}>İade oluştur</Button>}{d.type==="pos_sale"&&<Button variant="outline" onClick={()=>{document.body.classList.add("thermal-print");window.print();document.body.classList.remove("thermal-print");}}>Termal fiş yazdır</Button>}</div>
      {(["sale_invoice", "purchase_invoice", "sales_return", "purchase_return", "pos_sale"].includes(d.type)) && <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-4 print:hidden"><div className="text-sm">Ödenen: <span className="num">{money(d.paid_amount)}</span> · Kalan: <span className="num">{money(Number(d.grand_total) - Number(d.paid_amount))}</span></div>{["approved", "partially_paid"].includes(d.status) && Number(d.grand_total) > Number(d.paid_amount) && <Button onClick={() => setPayOpen(true)}>{["sale_invoice", "purchase_return", "pos_sale"].includes(d.type) ? "Tahsilat al" : "Ödeme yap"}</Button>}</div>}
      {returnOpen && <ReturnDialog doc={d} onClose={() => setReturnOpen(false)} />}
      {d.source_document_id && <p className="text-sm print:hidden">Kaynak belge: <Link to="/faturalar/$id" params={{ id: d.source_document_id }} className="underline">orijinal belgeyi aç</Link></p>}
      {payOpen && <PaymentDialog documentId={d.id} remaining={Number(d.grand_total) - Number(d.paid_amount)} inflow={["sale_invoice", "purchase_return", "pos_sale"].includes(d.type)} onClose={() => setPayOpen(false)} />}
      {canCancel && (
        <div className="flex justify-end print:hidden">
          <Button variant="outline" className="text-destructive" onClick={() => setCancelOpen(true)}><XCircle className="mr-1 h-4 w-4" />Belgeyi iptal et</Button>
        </div>
      )}
      <div className="document-print rounded-lg border bg-card p-4 md:p-8 print:border-0 print:p-0">
        <div className="flex flex-wrap items-start justify-between gap-6 border-b pb-6">
          <div>
            <div className="text-lg font-semibold">{c?.name ?? companyName}</div>
            <div className="text-xs text-muted-foreground">{[c?.tax_office, c?.tax_number].filter(Boolean).join(" · ")}</div>
            <p className="text-xs text-muted-foreground">{settings.data?.address}</p><p className="text-xs text-muted-foreground">{settings.data?.phone}</p>
          </div>
          <div className="text-right">
            <div className="text-xs uppercase tracking-wide text-muted-foreground">{DOC_TYPE_LABEL[d.type] ?? d.type}</div>
            <div className="font-mono text-xl font-semibold">{d.doc_number}</div>
            <Badge className="mt-1" variant={d.status === "cancelled" ? "destructive" : "secondary"}>{DOC_STATUS_LABEL[d.status] ?? d.status}</Badge>
          </div>
        </div>
        <div className="grid gap-6 border-b py-6 sm:grid-cols-2">
          <div>
            <div className="text-xs text-muted-foreground">Cari</div>
            <div className="font-medium">{p?.name ?? "-"}</div>
            <div className="text-xs text-muted-foreground">{[p?.tax_office, p?.tax_number].filter(Boolean).join(" · ")}</div>
            <div className="text-xs text-muted-foreground">{p?.address}</div>
          </div>
          <div className="text-sm sm:text-right">
            <div><span className="text-muted-foreground">Tarih: </span>{dateTime(d.doc_date)}</div>
            {d.due_date && <div><span className="text-muted-foreground">Vade: </span>{dateTime(d.due_date)}</div>}
          </div>
        </div>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Ürün</TableHead>
              <TableHead className="text-right">Miktar</TableHead>
              <TableHead className="text-right">Birim fiyat</TableHead>
              <TableHead className="text-right">İsk.</TableHead>
              <TableHead className="text-right">KDV</TableHead>
              <TableHead className="text-right">Tutar</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {d.document_items.map((it) => (
              <TableRow key={it.id}>
                <TableCell><div className="text-sm">{it.product_name_snapshot}</div><div className="font-mono text-xs text-muted-foreground">{it.product_sku_snapshot}</div>{it.fx_currency && it.fx_rate && <div className="num text-xs text-muted-foreground">{money(it.fx_unit_price, it.fx_currency)} · kur {Number(it.fx_rate).toLocaleString("tr-TR", { minimumFractionDigits: 4 })}</div>}</TableCell>
                <TableCell className="num text-right">{qty(it.quantity)} {it.product_unit_snapshot}</TableCell>
                <TableCell className="num text-right">{money(it.unit_price, d.currency)}</TableCell>
                <TableCell className="num text-right">%{Number(it.discount_rate)}</TableCell>
                <TableCell className="num text-right">%{Number(it.vat_rate)}</TableCell>
                <TableCell className="num text-right">{money(it.total, d.currency)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        <div className="mt-6 flex justify-end">
          <div className="w-64 space-y-1 text-sm">
            <Row label="Ara toplam" value={money(d.subtotal, d.currency)} />
            <Row label="İskonto" value={`- ${money(d.discount_total, d.currency)}`} />
            <Row label="KDV" value={money(d.vat_total, d.currency)} />
            <div className="flex justify-between border-t pt-2 text-base font-semibold"><span>Genel toplam</span><span className="num">{money(d.grand_total, d.currency)}</span></div>
          </div>
        </div>
        {d.description && <p className="mt-6 border-t pt-4 text-sm text-muted-foreground">{d.description}</p>}
        <p className="mt-5 whitespace-pre-wrap text-xs text-muted-foreground">{d.type==="pos_sale"?settings.data?.receipt_footer:settings.data?.invoice_footer}</p>
      </div>

      <Dialog open={cancelOpen} onOpenChange={setCancelOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Belgeyi iptal et</DialogTitle></DialogHeader>
          <p className="text-sm text-muted-foreground">Stok hareketleri ve cari bakiyesi geri alınır. Bu işlem geri döndürülemez.</p>
          <Input placeholder="İptal nedeni" value={reason} onChange={(e) => setReason(e.target.value)} />
          <DialogFooter>
            <Button variant="ghost" onClick={() => setCancelOpen(false)}>Vazgeç</Button>
            <Button variant="destructive" disabled={busy || !reason.trim()} onClick={cancel}>İptal et</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={deliveryOpen} onOpenChange={setDeliveryOpen}><DialogContent><DialogHeader><DialogTitle>Sevk irsaliyesi</DialogTitle></DialogHeader><Label>Alıcı</Label><Input value={recipient} onChange={e=>setRecipient(e.target.value)}/><Label>Teslimat adresi</Label><Input value={address} onChange={e=>setAddress(e.target.value)}/><Label>Tarih</Label><Input type="date" value={deliveryDate} onChange={e=>setDeliveryDate(e.target.value)}/><Button disabled={busy||!recipient.trim()} onClick={makeDelivery}>İrsaliyeyi oluştur</Button></DialogContent></Dialog>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return <div className="flex justify-between"><span className="text-muted-foreground">{label}</span><span className="num">{value}</span></div>;
}
