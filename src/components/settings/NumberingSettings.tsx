import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { errMsg } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const NUMBERED_TYPES: [string, string, string][] = [
  ["sale_invoice", "Satış faturası", "SF"],
  ["purchase_invoice", "Alış faturası", "AF"],
  ["sales_return", "Satış iadesi", "SI"],
  ["purchase_return", "Alış iadesi", "AI"],
  ["offer", "Teklif", "TK"],
  ["sale_order", "Satış siparişi", "SS"],
  ["purchase_order", "Alış siparişi", "AS"],
  ["pos_sale", "POS satışı", "POS"],
  ["delivery_note", "İrsaliye", "IRS"],
];

export function cleanPrefix(v: string) {
  return v.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8);
}

export function NumberingSettings({ companyId }: { companyId: string }) {
  const qc = useQueryClient();
  const year = new Date().getFullYear();
  const q = useQuery({
    queryKey: ["numbering", companyId],
    queryFn: async () => {
      const [s, seq] = await Promise.all([
        supabase.from("company_settings").select("document_prefixes").eq("company_id", companyId).maybeSingle(),
        supabase.from("document_sequences").select("doc_type,last_value").eq("company_id", companyId).eq("year", year),
      ]);
      if (s.error || seq.error) throw s.error || seq.error;
      return { prefixes: (s.data?.document_prefixes ?? {}) as Record<string, string>, seq: Object.fromEntries((seq.data ?? []).map((r) => [r.doc_type, r.last_value])) as Record<string, number> };
    },
  });
  if (q.error) return <p className="text-destructive">{errMsg(q.error)}</p>;
  if (!q.data) return <p>Yükleniyor…</p>;
  return <Form key={JSON.stringify(q.data.prefixes)} companyId={companyId} year={year} initial={q.data.prefixes} seq={q.data.seq} onSaved={() => qc.invalidateQueries({ queryKey: ["numbering", companyId] })} />;
}

function Form({ companyId, year, initial, seq, onSaved }: { companyId: string; year: number; initial: Record<string, string>; seq: Record<string, number>; onSaved: () => void }) {
  const [f, setF] = useState<Record<string, string>>(() => Object.fromEntries(NUMBERED_TYPES.map(([k, , d]) => [k, initial[k] || d])));
  const [busy, setBusy] = useState(false);
  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (NUMBERED_TYPES.some(([k]) => !f[k])) { toast.error("Ön ekler boş bırakılamaz"); return; }
    setBusy(true);
    const { error } = await supabase.from("company_settings").upsert({ company_id: companyId, document_prefixes: f }, { onConflict: "company_id" });
    setBusy(false);
    if (error) toast.error(errMsg(error)); else { toast.success("Belge ön ekleri kaydedildi"); onSaved(); }
  }
  return (
    <form onSubmit={save} className="max-w-3xl space-y-4 py-4">
      <p className="text-sm text-muted-foreground">Yeni belgeler <span className="num">ÖNEK-YIL-SIRA</span> biçiminde otomatik numaralanır. Sıra her yıl ve belge türü için ayrı ilerler; mevcut belgelerin numarası değişmez.</p>
      <div className="grid gap-4 sm:grid-cols-3">
        {NUMBERED_TYPES.map(([k, label]) => (
          <div key={k} className="space-y-1 rounded-md border p-3">
            <Label htmlFor={`prefix-${k}`}>{label}</Label>
            <Input id={`prefix-${k}`} className="num" value={f[k]} onChange={(e) => setF({ ...f, [k]: cleanPrefix(e.target.value) })} />
            <div className="num text-xs text-muted-foreground">Sıradaki: {f[k]}-{year}-{String((seq[k] ?? 0) + 1).padStart(5, "0")}</div>
          </div>
        ))}
      </div>
      <Button disabled={busy}>Ön ekleri kaydet</Button>
    </form>
  );
}
