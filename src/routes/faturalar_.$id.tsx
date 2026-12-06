import { useLicenseModules } from "@/lib/license";
import { Can } from "@/lib/permissions";
import { overdueDays } from "@/lib/due";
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
import { PrintFooter, PrintHeader, PrintParty, PrintSignatures, usePrintCompany } from "@/components/print/PrintParts";
import { discountLabels, printThermal, signatureLabels, vatBreakdown } from "@/lib/print";
import { amountInWords } from "@/lib/amount-words";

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
  const printCo = usePrintCompany();
  const { hasModule } = useLicenseModules();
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
  const payments = useQuery({
    queryKey: ["document-payments", id],
    queryFn: async () => {
      const { data, error } = await supabase.from("account_transactions").select("id, amount, transaction_date, description, status, accounts!account_transactions_account_id_fkey(name)").eq("document_id", id).in("type", ["collection", "payment"]).order("transaction_date", { ascending: false });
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
  const vatRows = vatBreakdown(d.document_items.map((it) => ({ quantity: Number(it.quantity), unit_price: Number(it.unit_price), discount_rate: Number(it.discount_rate), discount_rate2: Number(it.discount_rate2), discount_rate3: Number(it.discount_rate3), discount_rate4: Number(it.discount_rate4), vat_rate: Number(it.vat_rate) })));
  const fx = d.currency !== "TRY" && Number(d.exchange_rate) > 0 ? Number(d.exchange_rate) : 0;
  const canCancel = d.status !== "cancelled" && Number(d.paid_amount) === 0 && (role === "owner" || role === "admin");

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <div className="flex flex-wrap gap-2 print:hidden">{d.status==="approved"&&d.type==="offer"&&<><Button disabled={busy} variant="outline" onClick={()=>convert("sale_order")}>Siparişe dönüştür</Button><Button disabled={busy} onClick={()=>convert("sale_invoice")}>Faturaya dönüştür</Button></>}{d.status==="approved"&&["sale_order","purchase_order"].includes(d.type)&&<Button disabled={busy} onClick={()=>convert(d.type==="purchase_order"?"purchase_invoice":"sale_invoice")}>Faturaya dönüştür</Button>}{["sale_invoice","purchase_invoice"].includes(d.type)&&!["draft","cancelled"].includes(d.status)&&(delivery.data?<Button asChild variant="outline"><Link to="/irsaliyeler">İrsaliye: {delivery.data.number}</Link></Button>:<Can perm="documents.create"><Button variant="outline" onClick={()=>{setOperationKey(newOperationKey());setRecipient(p?.name??"");setAddress(p?.address??"");setDeliveryOpen(true);}}>İrsaliye oluştur</Button></Can>)}{["sale_invoice","purchase_invoice","pos_sale"].includes(d.type)&&!["draft","cancelled"].includes(d.status)&&d.business_partner_id&&hasModule("returns")&&<Can perm="documents.create"><Button variant="outline" onClick={()=>setReturnOpen(true)}>İade oluştur</Button></Can>}{d.type==="pos_sale"&&<Button variant="outline" onClick={printThermal}>Termal fiş yazdır</Button>}</div>
      {(["sale_invoice", "purchase_invoice", "sales_return", "purchase_return", "pos_sale"].includes(d.type)) && (() => {
        const remaining = Number(d.grand_total) - Number(d.paid_amount);
        const late = overdueDays(d.due_date, remaining, d.status);
        return (
          <div className="space-y-3 border-b pb-4 print:hidden">
            <div className="grid gap-3 sm:grid-cols-4">
              <div className="rounded-lg border bg-card p-3"><div className="text-xs text-muted-foreground">Toplam</div><div className="num font-semibold">{money(d.grand_total)}</div></div>
              <div className="rounded-lg border bg-card p-3"><div className="text-xs text-muted-foreground">Ödenen</div><div className="num font-semibold">{money(d.paid_amount)}</div></div>
              <div className="rounded-lg border bg-card p-3"><div className="text-xs text-muted-foreground">Kalan</div><div className={`num font-semibold ${remaining > 0 ? "text-destructive" : ""}`}>{money(remaining)}</div></div>
              <div className="rounded-lg border bg-card p-3"><div className="text-xs text-muted-foreground">Vade</div><div className="text-sm font-semibold">{d.due_date ? new Date(d.due_date).toLocaleDateString("tr-TR") : "—"}</div>{late > 0 && <div className="text-xs font-medium text-destructive">{late} gün gecikti</div>}</div>
            </div>
            {["approved", "partially_paid"].includes(d.status) && remaining > 0 && <Can perm="payments.manage"><div className="flex justify-end"><Button onClick={() => setPayOpen(true)}>{["sale_invoice", "purchase_return", "pos_sale"].includes(d.type) ? "Tahsilat al" : "Ödeme yap"}</Button></div></Can>}
            <div className="rounded-lg border bg-card">
              <div className="border-b px-3 py-2 text-sm font-semibold">Tahsilat / ödeme geçmişi</div>
              {payments.data?.length ? (
                <table className="w-full text-sm"><thead><tr className="text-left text-xs text-muted-foreground"><th className="px-3 py-2">Tarih</th><th className="px-3 py-2">Hesap</th><th className="px-3 py-2">Açıklama</th><th className="px-3 py-2">Durum</th><th className="px-3 py-2 text-right">Tutar</th></tr></thead>
                  <tbody>{payments.data.map((t) => <tr key={t.id} className="border-t"><td className="px-3 py-2">{new Date(t.transaction_date).toLocaleDateString("tr-TR")}</td><td className="px-3 py-2">{t.accounts?.name ?? "—"}</td><td className="px-3 py-2 text-muted-foreground">{t.description}</td><td className="px-3 py-2">{t.status === "cancelled" ? <span className="text-destructive">İptal</span> : "Aktif"}</td><td className={`num px-3 py-2 text-right ${t.status === "cancelled" ? "line-through text-muted-foreground" : ""}`}>{money(t.amount)}</td></tr>)}</tbody></table>
              ) : <p className="px-3 py-4 text-sm text-muted-foreground">Bu belgeye henüz tahsilat/ödeme yapılmadı.</p>}
            </div>
          </div>
        );
      })()}
      {returnOpen && <ReturnDialog doc={d} onClose={() => setReturnOpen(false)} />}
      {d.source_document_id && <p className="text-sm print:hidden">Kaynak belge: <Link to="/faturalar/$id" params={{ id: d.source_document_id }} className="underline">orijinal belgeyi aç</Link></p>}
      {payOpen && <PaymentDialog documentId={d.id} remaining={Number(d.grand_total) - Number(d.paid_amount)} inflow={["sale_invoice", "purchase_return", "pos_sale"].includes(d.type)} onClose={() => setPayOpen(false)} />}
      {canCancel && (
        <div className="flex justify-end print:hidden">
          <Can perm="documents.cancel"><Button variant="outline" className="text-destructive" onClick={() => setCancelOpen(true)}><XCircle className="mr-1 h-4 w-4" />Belgeyi iptal et</Button></Can>
        </div>
      )}
      {d.type === "pos_sale" && <div className="thermal-receipt hidden">
        <div className="text-center"><div className="font-semibold">{c?.name ?? companyName}</div><div>{settings.data?.address}</div><div>{settings.data?.phone}</div>{c?.tax_number && <div>VKN {c.tax_number}</div>}</div>
        <div className="my-1 border-t border-dashed" /><div className="flex justify-between"><span>{d.doc_number}</span><span>{dateTime(d.doc_date)}</span></div><div className="my-1 border-t border-dashed" />
        {d.document_items.map((it) => <div key={it.id}><div>{it.product_name_snapshot}</div><div className="flex justify-between"><span>{qty(it.quantity)} x {money(it.unit_price, d.currency)}</span><span>{money(it.total, d.currency)}</span></div></div>)}
        <div className="my-1 border-t border-dashed" /><div className="flex justify-between"><span>KDV</span><span>{money(d.vat_total, d.currency)}</span></div><div className="flex justify-between text-sm font-semibold"><span>TOPLAM</span><span>{money(d.grand_total, d.currency)}</span></div>
        <div className="my-1 border-t border-dashed" /><p className="whitespace-pre-wrap text-center">{settings.data?.receipt_footer || "Teşekkür ederiz"}</p>
      </div>}
      <div className="document-print print-doc relative overflow-hidden print:overflow-visible rounded-lg border bg-card p-5 shadow-sm md:p-10">
        {d.status === "cancelled" && <div className="print-cancel pointer-events-none absolute inset-0 grid place-items-center"><span className="-rotate-12 rounded border-4 border-destructive px-6 py-2 text-5xl font-bold tracking-widest text-destructive opacity-25">İPTAL</span></div>}
        <PrintHeader company={{ ...printCo, ...c, name: c?.name ?? companyName, address: settings.data?.address, phone: settings.data?.phone, email: settings.data?.email }} title={DOC_TYPE_LABEL[d.type] ?? d.type} number={d.doc_number}
          party={<PrintParty label={["purchase_invoice", "purchase_order", "sales_return"].includes(d.type) ? "Satıcı / Gönderen" : "Sayın"} name={p?.name} lines={[p?.address, p?.phone && `Tel: ${p.phone}`, p?.tax_office && `Vergi Dairesi: ${p.tax_office}`, p?.tax_number && `VKN/TCKN: ${p.tax_number}`]} />}
          meta={[["Belge Tipi", DOC_TYPE_LABEL[d.type] ?? d.type], ["Düzenleme Tarihi", new Date(d.doc_date).toLocaleDateString("tr-TR")], ["Düzenleme Saati", new Date(d.doc_date).toLocaleTimeString("tr-TR")], ...(d.due_date ? [["Vade Tarihi", new Date(d.due_date).toLocaleDateString("tr-TR")] as [string, string]] : []), ...(d.currency !== "TRY" ? [["Para Birimi", d.currency] as [string, string]] : [])]} />
        <table className="print-table mt-3 w-full text-xs">
          <thead><tr className="border-y"><th className="w-10 p-2 text-left">Sıra No</th><th className="p-2 text-left">Mal Hizmet</th><th className="p-2 text-right">Miktar</th><th className="p-2 text-right">Birim Fiyat</th><th className="p-2 text-right">İskonto Oranı</th><th className="p-2 text-right">KDV Oranı</th><th className="p-2 text-right">KDV Tutarı</th><th className="p-2 text-right">Mal Hizmet Tutarı</th></tr></thead>
          <tbody>{d.document_items.map((it, i) => { const line = vatBreakdown([{ quantity: Number(it.quantity), unit_price: Number(it.unit_price), discount_rate: Number(it.discount_rate), discount_rate2: Number(it.discount_rate2), discount_rate3: Number(it.discount_rate3), discount_rate4: Number(it.discount_rate4), vat_rate: Number(it.vat_rate) }])[0]; const dl = discountLabels([it.discount_rate, it.discount_rate2, it.discount_rate3, it.discount_rate4]); return (
            <tr key={it.id} className="border-b">
              <td className="num p-2 align-top">{i + 1}</td>
              <td className="p-2 align-top"><div>{it.product_name_snapshot}</div>{(it.product_sku_snapshot || it.fx_currency) && <div className="num text-[10px] text-muted-foreground">{it.product_sku_snapshot}{it.fx_currency && it.fx_rate ? ` · ${money(it.fx_unit_price, it.fx_currency)} @ ${Number(it.fx_rate).toLocaleString("tr-TR", { minimumFractionDigits: 4 })}` : ""}</div>}</td>
              <td className="num whitespace-nowrap p-2 text-right align-top">{qty(it.quantity)} {it.product_unit_snapshot}</td>
              <td className="num whitespace-nowrap p-2 text-right align-top">{money(it.unit_price, d.currency)}</td>
              <td className="num whitespace-nowrap p-2 text-right align-top">{dl.length ? dl.join(" + ") : ""}</td>
              <td className="num p-2 text-right align-top">%{Number(it.vat_rate).toLocaleString("tr-TR", { minimumFractionDigits: 2 })}</td>
              <td className="num whitespace-nowrap p-2 text-right align-top">{money(line?.vat ?? 0, d.currency)}</td>
              <td className="num whitespace-nowrap p-2 text-right align-top">{money(line?.base ?? 0, d.currency)}</td>
            </tr>); })}</tbody>
        </table>
        <div className="print-keep mt-3 flex justify-end">
          <table className="print-totals w-[22rem] text-xs"><tbody>
            <TotalRow label="Mal Hizmet Toplam Tutarı" value={money(d.subtotal, d.currency)} />
            {Number(d.discount_total) > 0 && <TotalRow label="Toplam İskonto" value={money(d.discount_total, d.currency)} />}
            {vatRows.map((v) => <TotalRow key={`b${v.rate}`} label={`KDV Matrahı (%${v.rate})`} value={money(v.base, d.currency)} />)}
            {vatRows.map((v) => <TotalRow key={`v${v.rate}`} label={`Hesaplanan KDV (%${v.rate})`} value={money(v.vat, d.currency)} />)}
            <TotalRow label="Vergiler Dahil Toplam Tutar" value={money(d.grand_total, d.currency)} />
            <TotalRow label="Ödenecek Tutar" value={money(d.grand_total, d.currency)} strong />
            {fx > 0 && <><TotalRow label="Döviz Kuru" value={fx.toLocaleString("tr-TR", { minimumFractionDigits: 4 })} /><TotalRow label="Hesaplanan KDV (TL)" value={money(Number(d.vat_total) * fx)} /><TotalRow label="Ödenecek Tutar (TL)" value={money(Number(d.grand_total) * fx)} strong /></>}
          </tbody></table>
        </div>
        <div className="print-notes print-keep mt-4 space-y-1.5 border p-2 text-xs">
          <div><b>Yalnız:</b> {amountInWords(d.grand_total, d.currency).replace(/^Yalnız\s*/i, "")}</div>
          {d.description && <div><b>Not:</b> {d.description}</div>}
          {Number(d.paid_amount) > 0 && <div><b>Ödenen / Kalan:</b> {money(d.paid_amount, d.currency)} / {money(Number(d.grand_total) - Number(d.paid_amount), d.currency)}</div>}
        </div>
        <PrintSignatures labels={signatureLabels(d.type)} />
        <PrintFooter note={settings.data?.invoice_footer} />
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

function TotalRow({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return <tr className={strong ? "font-bold" : ""}><td className="border px-2 py-1 text-right font-bold">{label}</td><td className="num whitespace-nowrap border px-2 py-1 text-right">{value}</td></tr>;
}

function Row({ label, value }: { label: string; value: string }) {
  return <div className="flex justify-between"><span className="text-muted-foreground">{label}</span><span className="num">{value}</span></div>;
}
