import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { AppShell } from "@/components/AppShell";
import { PaymentDialog } from "@/components/PaymentDialog";
import { PartnerName } from "@/components/partners/Partner360Drawer";
import { financeHead, useFinanceData } from "@/lib/finance";
import { DOC_TYPE_LABEL, dateTime, errMsg, money } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const Route = createFileRoute("/tahsilatlar")({ head: () => financeHead("Tahsilat & Ödeme", "Açık faturaları kısmi veya tam tahsil edin ve ödeyin."), component: () => <AppShell title="Tahsilat & Ödeme"><Page /></AppShell> });
function Page() {
  const q = useFinanceData(); const [pay, setPay] = useState<any>(null);
  if (q.error) return <p role="alert" className="text-destructive">{errMsg(q.error)}</p>;
  return <div className="rounded-xl border bg-card"><Table><TableHeader><TableRow><TableHead>Belge</TableHead><TableHead>Cari</TableHead><TableHead>Tarih</TableHead><TableHead className="text-right">Kalan</TableHead><TableHead /></TableRow></TableHeader><TableBody>{q.data?.documents.map(d => { const remaining = Number(d.grand_total) - Number(d.paid_amount); const inflow = ["sale_invoice", "purchase_return", "pos_sale"].includes(d.type); return <TableRow key={d.id}><TableCell><Link className="font-mono hover:underline" to="/faturalar/$id" params={{ id: d.id }}>{d.doc_number}</Link><div className="text-xs text-muted-foreground">{DOC_TYPE_LABEL[d.type]}</div></TableCell><TableCell><PartnerName id={d.business_partner_id} name={d.business_partners?.name} /></TableCell><TableCell>{dateTime(d.doc_date)}</TableCell><TableCell className="num text-right">{money(remaining)}</TableCell><TableCell><Button size="sm" onClick={() => setPay({ id: d.id, remaining, inflow })}>{inflow ? "Tahsil et" : "Öde"}</Button></TableCell></TableRow>; })}{q.data?.documents.length === 0 && <TableRow><TableCell colSpan={5} className="py-10 text-center text-muted-foreground">Açık fatura yok.</TableCell></TableRow>}</TableBody></Table>{pay && <PaymentDialog documentId={pay.id} remaining={pay.remaining} inflow={pay.inflow} onClose={() => setPay(null)} />}</div>;
}