import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useFinanceData } from "@/lib/finance";
import { errMsg, money, newOperationKey } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { PrintModal, ReceiptBody, usePrintCompany } from "@/components/print/PrintParts";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export function PaymentDialog({ documentId, remaining, inflow, onClose }: { documentId: string; remaining: number; inflow: boolean; onClose: () => void }) {
  const data = useFinanceData();
  const qc = useQueryClient();
  const [account, setAccount] = useState("");
  const [amount, setAmount] = useState(String(remaining));
  const [description, setDescription] = useState("");
  const [key] = useState(newOperationKey);
  const [busy, setBusy] = useState(false);
  const printCo = usePrintCompany();
  const [receipt, setReceipt] = useState<null | { amount: number; account: string; doc: string; partner: string; partnerLines: (string | null)[] }>(null);
  async function save(e: React.FormEvent) {
    e.preventDefault(); setBusy(true);
    try {
      const { error } = await supabase.rpc("document_pay", { _document_id: documentId, _account_id: account, _amount: Number(amount), _operation_key: key, _description: description });
      if (error) throw error;
      await qc.invalidateQueries(); toast.success(inflow ? "Tahsilat kaydedildi" : "Ödeme kaydedildi");
      const { data: doc } = await supabase.from("documents").select("doc_number, business_partners(name, tax_number, tax_office, address)").eq("id", documentId).maybeSingle();
      const bp = doc?.business_partners;
      setReceipt({ amount: Number(amount), account: data.data?.accounts.find((a) => a.id === account)?.name ?? "", doc: doc?.doc_number ?? "", partner: bp?.name ?? "-", partnerLines: [bp?.address ?? null, bp && (bp.tax_office || bp.tax_number) ? `VD: ${bp.tax_office || "-"} · VKN/TCKN: ${bp.tax_number || "-"}` : null] });
    } catch (error) { toast.error(errMsg(error)); } finally { setBusy(false); }
  }
  if (receipt) return <PrintModal title={inflow ? "Tahsilat makbuzu" : "Tediye makbuzu"} printLabel="Makbuzu yazdır" onClose={onClose}>
    <ReceiptBody company={printCo} title={inflow ? "Tahsilat Makbuzu" : "Tediye Makbuzu"} date={new Date().toISOString()} account={receipt.account} partyLabel={inflow ? "Ödeyen" : "Ödenen"} party={receipt.partner} partyLines={receipt.partnerLines} amount={receipt.amount}
      sentence={`${receipt.doc} numaralı belgeye istinaden aşağıdaki tutar ${inflow ? "tahsil edilmiştir" : "ödenmiştir"}.`} description={description} signatures={inflow ? ["Ödeyen", "Tahsil Eden"] : ["Ödeyen", "Teslim Alan"]} />
  </PrintModal>;
  return <Dialog open onOpenChange={(open) => !open && onClose()}><DialogContent><DialogHeader><DialogTitle>{inflow ? "Fatura tahsilatı" : "Fatura ödemesi"}</DialogTitle></DialogHeader><form onSubmit={save} className="space-y-4">
    <div className="flex justify-between text-sm"><span>Kalan</span><span className="num">{money(remaining)}</span></div>
    <Label>TL hesabı</Label><Select value={account} onValueChange={setAccount}><SelectTrigger><SelectValue placeholder="Hesap seçin" /></SelectTrigger><SelectContent>{data.data?.accounts.map(a => <SelectItem key={a.id} value={a.id}>{a.name} · {money(a.balance)}</SelectItem>)}</SelectContent></Select>
    {data.error && <p role="alert" className="text-sm text-destructive">{errMsg(data.error)}</p>}
    <Label htmlFor="payment-amount">Tutar</Label><Input id="payment-amount" type="number" required min="0.01" max={remaining} step="0.01" value={amount} onChange={e => setAmount(e.target.value)} />
    <Label htmlFor="payment-description">Açıklama</Label><Input id="payment-description" value={description} onChange={e => setDescription(e.target.value)} />
    <DialogFooter><Button type="button" variant="ghost" onClick={onClose}>Vazgeç</Button><Button disabled={busy || !account} type="submit">Kaydet</Button></DialogFooter>
  </form></DialogContent></Dialog>;
}