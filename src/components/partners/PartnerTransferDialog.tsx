import { dateInputToIso } from "@/lib/format";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { errMsg, money, newOperationKey } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

/** Cari virman: moves balance between two partners without touching cash. */
export function PartnerTransferDialog({ partner, partners, onClose }: { partner: Tables<"business_partners">; partners: Tables<"business_partners">[]; onClose: () => void }) {
  const qc = useQueryClient();
  const [direction, setDirection] = useState<"out" | "in">("out");
  const [other, setOther] = useState("");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [description, setDescription] = useState("");
  const [key] = useState(newOperationKey);
  const [busy, setBusy] = useState(false);
  const target = partners.find((p) => p.id === other);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!other) { toast.error("Karşı cari seçin"); return; }
    setBusy(true);
    const from = direction === "out" ? partner.id : other;
    const to = direction === "out" ? other : partner.id;
    const { error } = await supabase.rpc("partner_transfer", { _from_partner_id: from, _to_partner_id: to, _amount: Number(amount), _date: dateInputToIso(date), _description: description, _operation_key: key });
    setBusy(false);
    if (error) { toast.error(errMsg(error)); return; }
    toast.success("Virman kaydedildi");
    qc.invalidateQueries();
    onClose();
  }
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader><DialogTitle>Cari virman / mahsup</DialogTitle></DialogHeader>
        <form onSubmit={submit} className="space-y-3">
          <p className="text-sm text-muted-foreground">Kasa veya banka hareketi oluşmaz. Örneğin müşteriden alacağınızı tedarikçiye olan borcunuzla kapatabilirsiniz.</p>
          <Select value={direction} onValueChange={(v) => setDirection(v as "out" | "in")}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="out">{partner.name} bakiyesini azalt → karşı cariye aktar</SelectItem><SelectItem value="in">Karşı cariden {partner.name} hesabına aktar</SelectItem></SelectContent></Select>
          <Label>Karşı cari</Label>
          <Select value={other} onValueChange={setOther}><SelectTrigger aria-label="Karşı cari"><SelectValue placeholder="Cari seçin" /></SelectTrigger><SelectContent>{partners.filter((p) => p.id !== partner.id && p.is_active).map((p) => <SelectItem key={p.id} value={p.id}>{p.name} · {money(p.balance)}</SelectItem>)}</SelectContent></Select>
          <div className="grid grid-cols-2 gap-3"><div><Label>Tutar (TL)</Label><Input aria-label="Virman tutarı" required type="number" min="0.01" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} /></div><div><Label>Tarih</Label><Input type="date" required value={date} onChange={(e) => setDate(e.target.value)} /></div></div>
          <Input placeholder="Açıklama" value={description} onChange={(e) => setDescription(e.target.value)} />
          {target && Number(amount) > 0 && <p className="num rounded-md bg-muted p-2 text-xs">Sonra: {partner.name} {money(Number(partner.balance) + (direction === "out" ? -1 : 1) * Number(amount))} · {target.name} {money(Number(target.balance) + (direction === "out" ? 1 : -1) * Number(amount))}</p>}
          <Button disabled={busy}>Virmanı kaydet</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
