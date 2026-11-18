import { useDeferredValue, useState } from "react";
import { SortHead } from "@/components/SortHead";
import { ListPagination } from "@/components/ListPagination";
import type { SortState } from "@/lib/sorting";
import { pagerProps, serverPageQuery, useServerPage } from "@/lib/server-page";
import { Partner360Button } from "@/components/partners/Partner360Drawer";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Pencil, Search, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { AppShell } from "@/components/AppShell";
import { Can } from "@/lib/permissions";
import { useCompanyId } from "@/lib/company";
import { PARTNER_TYPE_LABEL, errMsg, money } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { safeDelete } from "@/lib/safe-delete";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

type Partner = Tables<"business_partners">;

export const Route = createFileRoute("/cariler")({
  head: () => ({
    meta: [
      { title: "Cari Hesaplar | Nox Cloud" },
      { name: "description", content: "Müşteri ve tedarikçi bakiyeleri, kredi limitleri ve iskonto kademeleri." },
      { property: "og:title", content: "Cari Hesaplar | Nox Cloud" },
      { property: "og:description", content: "Müşteri ve tedarikçi bakiyeleri, kredi limitleri ve iskonto kademeleri." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: PartnersRoute,
});

function PartnersRoute() {
  const [editing, setEditing] = useState<Partner | "new" | null>(null);
  return (
    <AppShell title="Cari Hesaplar" actions={<Can perm="partners.edit"><Button onClick={() => setEditing("new")}><Plus className="mr-1 h-4 w-4" />Yeni cari</Button></Can>}>
      <PartnersPage editing={editing} setEditing={setEditing} />
    </AppShell>
  );
}

function PartnersPage({ editing, setEditing }: { editing: Partner | "new" | null; setEditing: (p: Partner | "new" | null) => void }) {
  const companyId = useCompanyId();
  const [tab, setTab] = useState<"all" | "customer" | "supplier">("all");
  const [q, setQ] = useState("");
  const dq = useDeferredValue(q);
  const [sort, setSort] = useState<SortState<"name" | "balance" | "credit_limit" | "created_at">>({ key: "name", dir: "asc" });
  const pager = useServerPage([tab, dq, sort]);

  const query = useQuery({
    queryKey: ["partners", companyId, tab, dq, sort, pager.page, pager.size],
    ...serverPageQuery,
    queryFn: async () => {
      let query = supabase.from("business_partners").select("*", { count: "exact" }).eq("company_id", companyId)
        .order(sort.key, { ascending: sort.dir === "asc" }).order("id").range(pager.from, pager.to);
      if (tab !== "all") query = query.in("type", [tab, "both"]);
      const term = dq.trim().replace(/[%,()]/g, "");
      if (term) query = query.or(`name.ilike.%${term}%,tax_number.ilike.%${term}%,phone.ilike.%${term}%`);
      const { data, error, count } = await query;
      if (error) throw error;
      return { rows: data, total: count ?? 0 };
    },
  });
  const list = { data: query.data?.rows };
  const qc = useQueryClient();

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)}>
          <TabsList>
            <TabsTrigger value="all">Tümü</TabsTrigger>
            <TabsTrigger value="customer">Müşteriler</TabsTrigger>
            <TabsTrigger value="supplier">Tedarikçiler</TabsTrigger>
          </TabsList>
        </Tabs>
        <div className="relative w-full max-w-xs">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input className="pl-9" placeholder="Ad, vergi no, telefon…" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
      </div>
      <div className="rounded-xl border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <SortHead label="Cari" k="name" sort={sort} onSort={setSort} />
              <TableHead>Tür</TableHead>
              <TableHead>Vergi</TableHead>
              <SortHead label="Kredi limiti" k="credit_limit" sort={sort} onSort={setSort} firstDir="desc" className="text-right" />
              <TableHead className="text-right">İskonto</TableHead>
              <SortHead label="Bakiye" k="balance" sort={sort} onSort={setSort} firstDir="desc" className="text-right" />
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {list.data?.map((p) => {
              const bal = Number(p.balance);
              const over = Number(p.credit_limit) > 0 && bal > Number(p.credit_limit);
              const discounts = [p.discount1, p.discount2, p.discount3, p.discount4].map(Number).filter((d) => d > 0);
              return (
                <TableRow key={p.id}>
                  <TableCell>
                    <Link to="/cariler/$id" params={{id:p.id}} className="font-medium hover:underline">{p.name}</Link>
                    <div className="text-xs text-muted-foreground">{[p.phone, p.email].filter(Boolean).join(" · ")}</div>
                  </TableCell>
                  <TableCell><Badge variant="secondary">{PARTNER_TYPE_LABEL[p.type]}</Badge>{!p.is_active && <Badge variant="outline" className="ml-1">Arşiv</Badge>}</TableCell>
                  <TableCell className="text-xs">{p.tax_number}<div className="text-muted-foreground">{p.tax_office}</div></TableCell>
                  <TableCell className="num text-right">{Number(p.credit_limit) ? money(p.credit_limit, p.currency) : "-"}</TableCell>
                  <TableCell className="num text-right text-xs">{discounts.length ? discounts.map((d) => `%${d}`).join(" + ") : "-"}</TableCell>
                  <TableCell className="text-right">
                    <div className={`num ${bal > 0 ? "text-success" : bal < 0 ? "text-destructive" : ""}`}>{money(Math.abs(bal), p.currency)}</div>
                    <div className="text-xs text-muted-foreground">{bal > 0 ? "Alacak" : bal < 0 ? "Borç" : ""}{over && <span className="ml-1 text-destructive">· limit aşıldı</span>}</div>
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-right"><Partner360Button id={p.id} /><Button size="icon" variant="ghost" onClick={() => setEditing(p)}><Pencil className="h-4 w-4" /></Button><Button size="icon" variant="ghost" aria-label="Cariyi sil" className="text-destructive" onClick={async () => { if (await safeDelete("partner", p.id, p.name)) qc.invalidateQueries(); }}><Trash2 className="h-4 w-4" /></Button></TableCell>
                </TableRow>
              );
            })}
            {list.data?.length === 0 && (
              <TableRow><TableCell colSpan={7} className="py-10 text-center text-muted-foreground">Kayıt yok.</TableCell></TableRow>
            )}
          </TableBody>
        </Table>
        <div className="px-3"><ListPagination {...pagerProps(pager, query.data?.total ?? 0)} /></div>
      </div>
      {editing && <PartnerDialog partner={editing === "new" ? null : editing} onClose={() => setEditing(null)} />}
    </div>
  );
}

function PartnerDialog({ partner, onClose }: { partner: Partner | null; onClose: () => void }) {
  const companyId = useCompanyId();
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [f, setF] = useState({
    name: partner?.name ?? "",
    type: partner?.type ?? "customer",
    phone: partner?.phone ?? "",
    email: partner?.email ?? "",
    address: partner?.address ?? "",
    tax_number: partner?.tax_number ?? "",
    tax_office: partner?.tax_office ?? "",
    credit_limit: String(partner?.credit_limit ?? 0),
    discount1: String(partner?.discount1 ?? 0),
    discount2: String(partner?.discount2 ?? 0),
    discount3: String(partner?.discount3 ?? 0),
    discount4: String(partner?.discount4 ?? 0),
  });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const payload = {
      name: f.name.trim(),
      type: f.type as Partner["type"],
      phone: f.phone || null,
      email: f.email || null,
      address: f.address || null,
      tax_number: f.tax_number || null,
      tax_office: f.tax_office || null,
      credit_limit: Number(f.credit_limit),
      discount1: Number(f.discount1),
      discount2: Number(f.discount2),
      discount3: Number(f.discount3),
      discount4: Number(f.discount4),
    };
    const { error } = partner
      ? await supabase.from("business_partners").update(payload).eq("id", partner.id)
      : await supabase.from("business_partners").insert({ ...payload, company_id: companyId });
    setBusy(false);
    if (error) { toast.error(errMsg(error)); return; }
    toast.success("Cari kaydedildi");
    qc.invalidateQueries({ queryKey: ["partners", companyId] });
    onClose();
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader><DialogTitle>{partner ? "Cariyi düzenle" : "Yeni cari"}</DialogTitle></DialogHeader>
        <form onSubmit={save} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-2 sm:col-span-1"><Field label="Ünvan *"><Input required value={f.name} onChange={set("name")} /></Field></div>
            <Field label="Tür">
              <Select value={f.type} onValueChange={(v) => setF({ ...f, type: v as Partner["type"] })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="customer">Müşteri</SelectItem>
                  <SelectItem value="supplier">Tedarikçi</SelectItem>
                  <SelectItem value="both">Müşteri + Tedarikçi</SelectItem>
                </SelectContent>
              </Select>
            </Field>
            <Field label="Telefon"><Input value={f.phone} onChange={set("phone")} /></Field>
            <Field label="E-posta"><Input type="email" value={f.email} onChange={set("email")} /></Field>
            <Field label="Vergi no"><Input value={f.tax_number} onChange={set("tax_number")} /></Field>
            <Field label="Vergi dairesi"><Input value={f.tax_office} onChange={set("tax_office")} /></Field>
            <div className="col-span-2"><Field label="Adres"><Input value={f.address} onChange={set("address")} /></Field></div>
            <Field label="Kredi limiti (TL)"><Input type="number" min="0" step="0.01" value={f.credit_limit} onChange={set("credit_limit")} /></Field>
          </div>
          <div>
            <Label className="text-xs">İskonto kademeleri (%)</Label>
            <div className="mt-1.5 grid grid-cols-4 gap-2">
              {(["discount1", "discount2", "discount3", "discount4"] as const).map((k, i) => (
                <Input key={k} type="number" min="0" max="100" step="0.01" aria-label={`İskonto ${i + 1}`} value={f[k]} onChange={set(k)} />
              ))}
            </div>
          </div>
          {partner && <p className="text-xs text-muted-foreground">Bakiye; fatura, tahsilat ve ödeme işlemleriyle otomatik güncellenir, elle değiştirilemez.</p>}
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>Vazgeç</Button>
            <Button type="submit" disabled={busy}>Kaydet</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="space-y-1.5"><Label className="text-xs">{label}</Label>{children}</div>;
}
