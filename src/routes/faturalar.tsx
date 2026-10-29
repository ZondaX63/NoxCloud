import { useDeferredValue, useState } from "react";
import { SortHead } from "@/components/SortHead";
import { ListPagination } from "@/components/ListPagination";
import type { SortState } from "@/lib/sorting";
import { pagerProps, serverPageQuery, useServerPage } from "@/lib/server-page";
import { overdueDays } from "@/lib/due";
import { PartnerName } from "@/components/partners/Partner360Drawer";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Plus, Search } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/AppShell";
import { useCompanyId } from "@/lib/company";
import { DOC_STATUS_LABEL, DOC_TYPE_LABEL, dateTime, money } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const Route = createFileRoute("/faturalar")({
  head: () => ({
    meta: [
      { title: "Faturalar & Belgeler | Nox Cloud" },
      { name: "description", content: "Alış ve satış faturaları, iadeler, siparişler ve teklifler." },
      { property: "og:title", content: "Faturalar & Belgeler | Nox Cloud" },
      { property: "og:description", content: "Alış ve satış faturaları, iadeler, siparişler ve teklifler." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: DocumentsRoute,
});

function DocumentsRoute() {
  return (
    <AppShell
      title="Faturalar & Belgeler"
      actions={
        <>
          <Button variant="outline" asChild><Link to="/faturalar/yeni" search={{ tur: "purchase_invoice" }}><Plus className="mr-1 h-4 w-4" />Alış faturası</Link></Button>
          <Button asChild><Link to="/faturalar/yeni" search={{ tur: "sale_invoice" }}><Plus className="mr-1 h-4 w-4" />Satış faturası</Link></Button>
        </>
      }
    >
      <DocumentsPage />
    </AppShell>
  );
}

function DocumentsPage() {
  const companyId = useCompanyId();
  const [type, setType] = useState("all");
  const [status, setStatus] = useState("all");
  const [q, setQ] = useState("");
  const dq = useDeferredValue(q);
  const [sort, setSort] = useState<SortState<"doc_date" | "doc_number" | "due_date" | "grand_total" | "paid_amount">>({ key: "doc_date", dir: "desc" });
  const pager = useServerPage([type, status, dq, sort]);

  const query = useQuery({
    queryKey: ["documents", companyId, type, status, dq, sort, pager.page, pager.size],
    ...serverPageQuery,
    queryFn: async () => {
      let query = supabase
        .from("documents")
        .select("id, doc_number, type, status, doc_date, grand_total, paid_amount, due_date, currency, business_partner_id, business_partners(name)", { count: "exact" })
        .eq("company_id", companyId)
        .order(sort.key, { ascending: sort.dir === "asc", nullsFirst: false })
        .order("id")
        .range(pager.from, pager.to);
      if (type !== "all") query = query.eq("type", type as never);
      if (status === "overdue") query = query.in("status", ["approved", "partially_paid"]).lt("due_date", new Date().toISOString());
      else if (status !== "all") query = query.eq("status", status as never);
      const term = dq.trim().replace(/[%,()]/g, "");
      if (term) query = query.ilike("doc_number", `%${term}%`);
      const { data, error, count } = await query;
      if (error) throw error;
      return { rows: data, total: count ?? 0 };
    },
  });
  const list = { data: query.data?.rows };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <Select value={type} onValueChange={setType}>
          <SelectTrigger className="w-52"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Tüm belge türleri</SelectItem>
            {Object.entries(DOC_TYPE_LABEL).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={status} onValueChange={setStatus}>
          <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Tüm durumlar</SelectItem>
            <SelectItem value="approved">Açık (onaylı)</SelectItem>
            <SelectItem value="partially_paid">Kısmi ödendi</SelectItem>
            <SelectItem value="paid">Ödendi</SelectItem>
            <SelectItem value="overdue">Vadesi geçenler</SelectItem>
            <SelectItem value="cancelled">İptal</SelectItem>
          </SelectContent>
        </Select>
        <div className="relative w-full max-w-xs">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input className="pl-9" placeholder="Belge no…" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
      </div>
      <div className="rounded-xl border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <SortHead label="Belge no" k="doc_number" sort={sort} onSort={setSort} />
              <TableHead>Tür</TableHead>
              <TableHead>Cari</TableHead>
              <SortHead label="Tarih" k="doc_date" sort={sort} onSort={setSort} firstDir="desc" />
              <TableHead>Durum</TableHead>
              <SortHead label="Vade" k="due_date" sort={sort} onSort={setSort} />
              <SortHead label="Tutar" k="grand_total" sort={sort} onSort={setSort} firstDir="desc" className="text-right" />
              <SortHead label="Ödenen" k="paid_amount" sort={sort} onSort={setSort} firstDir="desc" className="text-right" />
              <TableHead className="text-right">Kalan</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {list.data?.map((d) => (
              <TableRow key={d.id}>
                <TableCell>
                  <Link to="/faturalar/$id" params={{ id: d.id }} className="font-mono text-sm font-medium hover:underline">{d.doc_number}</Link>
                </TableCell>
                <TableCell className="text-sm">{DOC_TYPE_LABEL[d.type] ?? d.type}</TableCell>
                <TableCell className="text-sm"><PartnerName id={d.business_partner_id} name={d.business_partners?.name} /></TableCell>
                <TableCell className="text-sm text-muted-foreground">{dateTime(d.doc_date)}</TableCell>
                <TableCell>
                  <Badge variant={d.status === "cancelled" ? "destructive" : d.status === "paid" ? "default" : d.status === "partially_paid" ? "outline" : "secondary"}>{DOC_STATUS_LABEL[d.status] ?? d.status}</Badge>
                </TableCell>
                <TableCell className="text-sm">{d.due_date ? new Date(d.due_date).toLocaleDateString("tr-TR") : "—"}{(() => { const late = overdueDays(d.due_date, Number(d.grand_total) - Number(d.paid_amount), d.status); return late > 0 ? <div className="text-xs font-medium text-destructive">{late} gün gecikti</div> : null; })()}</TableCell>
                <TableCell className={`num text-right ${d.status === "cancelled" ? "line-through text-muted-foreground" : ""}`}>{money(d.grand_total, d.currency)}</TableCell>
                <TableCell className="num text-right text-muted-foreground">{money(d.paid_amount, d.currency)}</TableCell>
                <TableCell className={`num text-right ${d.status !== "cancelled" && Number(d.grand_total) - Number(d.paid_amount) > 0.004 ? "font-medium text-destructive" : "text-muted-foreground"}`}>{d.status === "cancelled" ? "—" : money(Number(d.grand_total) - Number(d.paid_amount), d.currency)}</TableCell>
              </TableRow>
            ))}
            {list.data?.length === 0 && (
              <TableRow><TableCell colSpan={9} className="py-10 text-center text-muted-foreground">Henüz belge yok.</TableCell></TableRow>
            )}
          </TableBody>
        </Table>
        <div className="px-3"><ListPagination {...pagerProps(pager, query.data?.total ?? 0)} /></div>
      </div>
    </div>
  );
}
