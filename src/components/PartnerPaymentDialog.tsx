import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Printer } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useCompany } from "@/lib/company";
import { useFinanceData } from "@/lib/finance";
import { amountInWords } from "@/lib/amount-words";
import { errMsg, money, newOperationKey } from "@/lib/format";
import { PrintFooter, PrintHeader, PrintSignatures } from "@/components/print/PrintParts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

type Result = { allocated: { doc_number: string; amount: number }[]; unallocated: number };
type Receipt = Result & { partner: string; account: string; amount: number; inflow: boolean; date: string; description: string };

/** Faturaya bağlı olmayan cari tahsilat / ödeme; isteğe bağlı en eski açık faturalara otomatik mahsup. */
export function PartnerPaymentDialog({ partnerId, defaultInflow = true, onClose }: { partnerId?: string; defaultInflow?: boolean; onClose: () => void }) {
  const { companyId, companyName } = useCompany();
  const finance = useFinanceData();
  const qc = useQueryClient();
  const partners = useQuery({ queryKey: ["partners-all-active", companyId], enabled: !!companyId, queryFn: async () => {
    const { data, error } = await supabase.from("business_partners").select("id, name, balance").eq("company_id", companyId!).eq("is_active", true).order("name").limit(1000);
    if (error) throw error; return data;
  } });
  const [partner, setPartner] = useState(partnerId ?? "");
  const [inflow, setInflow] = useState(defaultInflow);
  const [account, setAccount] = useState("");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [description, setDescription] = useState("");
  const [fifo, setFifo] = useState(true);
  const [key] = useState(newOperationKey);
  const [busy, setBusy] = useState(false);
  const [receipt, setReceipt] = useState<Receipt | null>(null);

  async function save(e: React.FormEvent) {
    e.preventDefault(); setBusy(true);
    try {
      const { data, error } = await supabase.rpc("partner_payment_post", { _partner_id: partner, _account_id: account, _inflow: inflow, _amount: Number(amount), _date: new Date(date).toISOString(), _description: description, _fifo: fifo, _operation_key: key });
      if (error) throw error;
      const r = (data ?? {}) as Partial<Result> & { duplicate?: boolean };
      await qc.invalidateQueries();
      toast.success(inflow ? "Tahsilat kaydedildi" : "Ödeme kaydedildi");
      setReceipt({ allocated: r.allocated ?? [], unallocated: Number(r.unallocated ?? 0), amount: Number(amount), inflow, date, description,
        partner: partners.data?.find((p) => p.id === partner)?.name ?? "", account: finance.data?.accounts.find((a) => a.id === account)?.name ?? "" });
    } catch (err) { toast.error(errMsg(err)); } finally { setBusy(false); }
  }

  if (receipt) return <Dialog open onOpenChange={(o) => !o && onClose()}><DialogContent className="max-w-2xl print:max-w-none print:border-0 print:shadow-none">
    <DialogHeader className="print:hidden"><DialogTitle>{receipt.inflow ? "Tahsilat makbuzu" : "Tediye makbuzu"}</DialogTitle></DialogHeader>
    <div className="space-y-4 text-sm">
      <PrintHeader company={{ name: companyName }} title={receipt.inflow ? "Tahsilat Makbuzu" : "Tediye Makbuzu"} meta={[["Tarih", new Date(receipt.date).toLocaleDateString("tr-TR")], ["Hesap", receipt.account]]} />
      <p><b>{receipt.partner}</b> {receipt.inflow ? "carisinden" : "carisine"} aşağıdaki tutar {receipt.inflow ? "tahsil edilmiştir" : "ödenmiştir"}.</p>
      <div className="rounded-lg border p-3"><div className="num text-2xl font-semibold">{money(receipt.amount)}</div><div className="text-muted-foreground">Yalnız {amountInWords(receipt.amount)}</div></div>
      {receipt.allocated.length > 0 && <div><div className="font-medium">Mahsup edilen faturalar</div>{receipt.allocated.map((a) => <div key={a.doc_number} className="flex justify-between border-b py-1"><span className="font-mono">{a.doc_number}</span><span className="num">{money(a.amount)}</span></div>)}</div>}
      {receipt.unallocated > 0 && <div className="flex justify-between"><span>Faturaya bağlanmayan (cari hesaba)</span><span className="num">{money(receipt.unallocated)}</span></div>}
      {receipt.description && <p>Açıklama: {receipt.description}</p>}
      <PrintSignatures labels={[receipt.inflow ? "Teslim alan" : "Ödeyen", receipt.inflow ? "Teslim eden" : "Teslim alan"]} />
      <PrintFooter />
    </div>
    <DialogFooter className="print:hidden"><Button variant="ghost" onClick={onClose}>Kapat</Button><Button onClick={() => window.print()}><Printer className="mr-2 size-4" />Makbuzu yazdır</Button></DialogFooter>
  </DialogContent></Dialog>;

  const selected = partners.data?.find((p) => p.id === partner);
  return <Dialog open onOpenChange={(o) => !o && onClose()}><DialogContent><DialogHeader><DialogTitle>{inflow ? "Para girişi (tahsilat)" : "Para çıkışı (ödeme)"}</DialogTitle></DialogHeader>
    <form onSubmit={save} className="space-y-3">
      <div className="grid grid-cols-2 gap-2">
        <Button type="button" variant={inflow ? "default" : "outline"} onClick={() => setInflow(true)}>Tahsilat (para girişi)</Button>
        <Button type="button" variant={!inflow ? "default" : "outline"} onClick={() => setInflow(false)}>Ödeme (para çıkışı)</Button>
      </div>
      <Label>Cari</Label>
      <Select value={partner} onValueChange={setPartner} disabled={!!partnerId}><SelectTrigger><SelectValue placeholder="Cari seçin" /></SelectTrigger><SelectContent>{partners.data?.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}</SelectContent></Select>
      {selected && <p className="text-xs text-muted-foreground">Güncel bakiye: <span className="num">{money(Math.abs(Number(selected.balance)))}</span> {Number(selected.balance) > 0 ? "(bize borçlu)" : Number(selected.balance) < 0 ? "(biz borçluyuz)" : ""}</p>}
      <Label>Kasa / banka (TL)</Label>
      <Select value={account} onValueChange={setAccount}><SelectTrigger><SelectValue placeholder="Hesap seçin" /></SelectTrigger><SelectContent>{finance.data?.accounts.map((a) => <SelectItem key={a.id} value={a.id}>{a.name} · {money(a.balance)}</SelectItem>)}</SelectContent></Select>
      <div className="grid grid-cols-2 gap-3">
        <div><Label htmlFor="pp-amount">Tutar</Label><Input id="pp-amount" type="number" required min="0.01" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} /></div>
        <div><Label htmlFor="pp-date">Tarih</Label><Input id="pp-date" type="date" required value={date} onChange={(e) => setDate(e.target.value)} /></div>
      </div>
      <Label htmlFor="pp-desc">Açıklama</Label><Input id="pp-desc" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Örn. Havale, hesaba mahsuben" />
      <label className="flex items-start gap-2 text-sm"><Checkbox checked={fifo} onCheckedChange={(v) => setFifo(v === true)} className="mt-0.5" /><span>En eski açık faturalara otomatik mahsup et<span className="block text-xs text-muted-foreground">Artan tutar faturaya bağlanmadan cari hesaba (avans) işlenir.</span></span></label>
      <DialogFooter><Button type="button" variant="ghost" onClick={onClose}>Vazgeç</Button><Button type="submit" disabled={busy || !partner || !account}>Kaydet</Button></DialogFooter>
    </form>
  </DialogContent></Dialog>;
}
