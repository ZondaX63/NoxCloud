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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export function PaymentDialog({ documentId, remaining, inflow, onClose }: { documentId: string; remaining: number; inflow: boolean; onClose: () => void }) {
  const data = useFinanceData();
  const qc = useQueryClient();
  const [account, setAccount] = useState("");
  const [amount, setAmount] = useState(String(remaining));
  const [description, setDescription] = useState("");
  const [key] = useState(newOperationKey);
  const [busy, setBusy] = useState(false);
  async function save(e: React.FormEvent) {
    e.preventDefault(); setBusy(true);
    try {
      const { error } = await supabase.rpc("document_pay", { _document_id: documentId, _account_id: account, _amount: Number(amount), _operation_key: key, _description: description });
      if (error) throw error;
      await qc.invalidateQueries(); toast.success(inflow ? "Tahsilat kaydedildi" : "Ödeme kaydedildi"); onClose();
    } catch (error) { toast.error(errMsg(error)); } finally { setBusy(false); }
  }
  return <Dialog open onOpenChange={(open) => !open && onClose()}><DialogContent><DialogHeader><DialogTitle>{inflow ? "Fatura tahsilatı" : "Fatura ödemesi"}</DialogTitle></DialogHeader><form onSubmit={save} className="space-y-4">
    <div className="flex justify-between text-sm"><span>Kalan</span><span className="num">{money(remaining)}</span></div>
    <Label>TL hesabı</Label><Select value={account} onValueChange={setAccount}><SelectTrigger><SelectValue placeholder="Hesap seçin" /></SelectTrigger><SelectContent>{data.data?.accounts.map(a => <SelectItem key={a.id} value={a.id}>{a.name} · {money(a.balance)}</SelectItem>)}</SelectContent></Select>
    {data.error && <p role="alert" className="text-sm text-destructive">{errMsg(data.error)}</p>}
    <Label htmlFor="payment-amount">Tutar</Label><Input id="payment-amount" type="number" required min="0.01" max={remaining} step="0.01" value={amount} onChange={e => setAmount(e.target.value)} />
    <Label htmlFor="payment-description">Açıklama</Label><Input id="payment-description" value={description} onChange={e => setDescription(e.target.value)} />
    <DialogFooter><Button type="button" variant="ghost" onClick={onClose}>Vazgeç</Button><Button disabled={busy || !account} type="submit">Kaydet</Button></DialogFooter>
  </form></DialogContent></Dialog>;
}