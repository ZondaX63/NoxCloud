import { useState } from "react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { money } from "@/lib/format";
import { PAY_KINDS, type PayKind } from "@/lib/people";
import type { Tables } from "@/integrations/supabase/types";

export function PaymentList({ rows, onPrint }: { rows: Tables<"employee_payments">[]; onPrint?: (r: Tables<"employee_payments">) => void }) {
  const [asc, setAsc] = useState(false);
  rows = [...rows].sort((a, b) => (asc ? 1 : -1) * (a.payment_date.localeCompare(b.payment_date) || a.created_at.localeCompare(b.created_at)));
  if (!rows.length) return <p className="text-sm text-muted-foreground">Henüz ödeme kaydı yok.</p>;
  const total = rows.filter((r) => r.status === "active").reduce((s, r) => s + Number(r.amount), 0);
  return <div className="space-y-2"><Table><TableHeader><TableRow><TableHead><button type="button" onClick={() => setAsc(!asc)}>Tarih {asc ? "↑" : "↓"}</button></TableHead><TableHead>Tür</TableHead><TableHead>Açıklama</TableHead><TableHead className="text-right">Tutar</TableHead>{onPrint && <TableHead />}</TableRow></TableHeader>
    <TableBody>{rows.map((r) => <TableRow key={r.id} className={r.status === "cancelled" ? "text-muted-foreground line-through" : ""}>
      <TableCell>{new Date(r.payment_date).toLocaleDateString("tr-TR")}</TableCell>
      <TableCell>{PAY_KINDS[r.kind as PayKind] ?? r.kind}{r.status === "cancelled" && " (iptal)"}</TableCell>
      <TableCell>{r.description}</TableCell>
      <TableCell className="text-right font-mono tabular-nums">{money(r.amount)}</TableCell>{onPrint && <TableCell className="text-right">{r.status === "active" && <button type="button" className="text-xs underline" onClick={() => onPrint(r)}>Makbuz</button>}</TableCell>}</TableRow>)}</TableBody></Table>
    <p className="text-right text-sm">Toplam ödenen: <span className="font-mono font-semibold tabular-nums">{money(total)}</span></p></div>;
}
