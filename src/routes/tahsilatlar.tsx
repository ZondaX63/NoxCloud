import { Can } from "@/lib/permissions";
import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { PaymentDialog } from "@/components/PaymentDialog";
import { PartnerPaymentDialog } from "@/components/PartnerPaymentDialog";
import { PartnerName } from "@/components/partners/Partner360Drawer";
import { financeHead, useFinanceData } from "@/lib/finance";
import { DOC_TYPE_LABEL, dateTime, errMsg, money } from "@/lib/format";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const Route = createFileRoute("/tahsilatlar")({ head: () => financeHead("Tahsilat & Ödeme", "Cari tahsilat ve ödemeleri alın, açık faturaları kısmi veya tam kapatın."), component: TahsilatRoute });

function TahsilatRoute() {
  const [free, setFree] = useState(false);
  return <AppShell title="Tahsilat & Ödeme" actions={<Can perm="payments.manage"><Button onClick={() => setFree(true)}><Plus className="mr-1 size-4" />Cari tahsilat / ödeme</Button></Can>}><Page />{free && <PartnerPaymentDialog onClose={() => setFree(false)} />}</AppShell>;
}

function overdueDays(due: string | null) {
  if (!due) return 0;
  return Math.floor((Date.now() - new Date(due).getTime()) / 86400000);
}

function Page() {
  const q = useFinanceData(); const [pay, setPay] = useState<any>(null);
  if (q.error) return <p role="alert" className="text-destructive">{errMsg(q.error)}</p>;
  return <div className="rounded-xl border bg-card"><Table><TableHeader><TableRow><TableHead>Belge</TableHead><TableHead>Cari</TableHead><TableHead>Tarih</TableHead><TableHead>Vade</TableHead><TableHead>Durum</TableHead><TableHead className="text-right">Ödenen</TableHead><TableHead className="text-right">Kalan</TableHead><TableHead /></TableRow></TableHeader><TableBody>
    {q.data?.documents.map(d => {
      const remaining = Number(d.grand_total) - Number(d.paid_amount);
      const inflow = ["sale_invoice", "purchase_return", "pos_sale"].includes(d.type);
      const late = overdueDays(d.due_date);
      return <TableRow key={d.id}>
        <TableCell><Link className="font-mono hover:underline" to="/faturalar/$id" params={{ id: d.id }}>{d.doc_number}</Link><div className="text-xs text-muted-foreground">{DOC_TYPE_LABEL[d.type]}</div></TableCell>
        <TableCell><PartnerName id={d.business_partner_id} name={d.business_partners?.name} /></TableCell>
        <TableCell>{dateTime(d.doc_date)}</TableCell>
        <TableCell>{d.due_date ? <><div>{new Date(d.due_date).toLocaleDateString("tr-TR")}</div>{late > 0 && <div className="text-xs text-destructive">{late} gün gecikti</div>}</> : "—"}</TableCell>
        <TableCell>{d.status === "partially_paid" ? <Badge variant="secondary">Kısmi ödendi</Badge> : <Badge variant="outline">Açık</Badge>}</TableCell>
        <TableCell className="num text-right">{money(d.paid_amount)}</TableCell>
        <TableCell className="num text-right">{money(remaining)}</TableCell>
        <TableCell><Can perm="payments.manage"><Button size="sm" onClick={() => setPay({ id: d.id, remaining, inflow })}>{inflow ? "Tahsil et" : "Öde"}</Button></Can></TableCell>
      </TableRow>;
    })}
    {q.data?.documents.length === 0 && <TableRow><TableCell colSpan={8} className="py-10 text-center text-muted-foreground">Açık fatura yok.</TableCell></TableRow>}
  </TableBody></Table>{pay && <PaymentDialog documentId={pay.id} remaining={pay.remaining} inflow={pay.inflow} onClose={() => setPay(null)} />}</div>;
}
