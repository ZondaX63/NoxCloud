import { createContext, useContext, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowDownLeft,
  ArrowUpRight,
  FileText,
  Mail,
  MapPin,
  Phone,
  ScrollText,
  UserRound,
} from "lucide-react";
import { useCompany } from "@/lib/company";
import { usePermissions } from "@/lib/permissions";
import {
  newDocTypeFor,
  partner360Query,
  partnerDocumentsQuery,
  partnerLinesQuery,
  partnerTransactionsQuery,
} from "@/lib/customer360";
import {
  DOC_STATUS_LABEL,
  DOC_TYPE_LABEL,
  PARTNER_TYPE_LABEL,
  STOCK_TYPE_LABEL,
  TX_INFLOW,
  TX_TYPE_LABEL,
  dateTime,
  errMsg,
  money,
  qty,
} from "@/lib/format";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { PartnerNotes } from "@/components/partners/PartnerNotes";

const Ctx = createContext<(id: string) => void>(() => {});
/** Opens the shared Customer 360 panel from any screen inside the provider. */
export const usePartner360 = () => useContext(Ctx);

export function Partner360Provider({ children }: { children: ReactNode }) {
  const [id, setId] = useState<string | null>(null);
  return (
    <Ctx.Provider value={setId}>
      {children}
      <Sheet open={!!id} onOpenChange={(o) => !o && setId(null)}>
        <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-xl">
          {id && <Partner360 partnerId={id} onNavigate={() => setId(null)} />}
        </SheetContent>
      </Sheet>
    </Ctx.Provider>
  );
}

/** Clickable partner name that opens the panel; falls back to plain text without an id. */
export function PartnerName({
  id,
  name,
  className,
}: {
  id: string | null | undefined;
  name: string | null | undefined;
  className?: string;
}) {
  const open = usePartner360();
  if (!id) return <span className={className}>{name ?? "-"}</span>;
  return (
    <button
      type="button"
      className={`text-left hover:underline ${className ?? ""}`}
      onClick={() => open(id)}
    >
      {name ?? "-"}
    </button>
  );
}

function Partner360({ partnerId, onNavigate }: { partnerId: string; onNavigate: () => void }) {
  const { companyId } = useCompany();
  const { can, loading } = usePermissions();
  const q = useQuery({ ...partner360Query(companyId!, partnerId), enabled: !!companyId });
  if (q.isLoading || loading)
    return (
      <div className="space-y-3 pt-6">
        <Skeleton className="h-8 w-2/3" />
        <Skeleton className="h-24" />
        <Skeleton className="h-40" />
      </div>
    );
  if (q.error || !q.data)
    return (
      <p role="alert" className="pt-6 text-destructive">
        {q.error ? errMsg(q.error) : "Cari bulunamadı."}
      </p>
    );
  const { partner: p, open } = q.data;
  const bal = Number(p.balance);
  const showDocs = can("documents.view");
  const showFinance = can("payments.manage") || can("cash.manage");
  const over = Number(p.credit_limit) > 0 && bal > Number(p.credit_limit);
  return (
    <div className="space-y-5">
      <SheetHeader className="text-left">
        <div className="flex items-center gap-2">
          <Badge variant="secondary">{PARTNER_TYPE_LABEL[p.type]}</Badge>
          {!p.is_active && <Badge variant="outline">Pasif</Badge>}
        </div>
        <SheetTitle className="text-xl">{p.name}</SheetTitle>
        <SheetDescription>
          {[p.tax_office, p.tax_number].filter(Boolean).join(" · ") || "Vergi bilgisi yok"}
        </SheetDescription>
      </SheetHeader>
      <div className="grid gap-1.5 text-sm">
        {p.phone && (
          <a href={`tel:${p.phone}`} className="flex items-center gap-2 hover:underline">
            <Phone className="size-4 text-muted-foreground" />
            {p.phone}
          </a>
        )}
        {p.email && (
          <a href={`mailto:${p.email}`} className="flex items-center gap-2 hover:underline">
            <Mail className="size-4 text-muted-foreground" />
            {p.email}
          </a>
        )}
        {p.address && (
          <div className="flex items-start gap-2">
            <MapPin className="mt-0.5 size-4 text-muted-foreground" />
            {p.address}
          </div>
        )}
        {!p.phone && !p.email && !p.address && (
          <p className="text-muted-foreground">İletişim bilgisi girilmemiş.</p>
        )}
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="col-span-2 rounded-lg border bg-card p-4">
          <div className="text-xs text-muted-foreground">Güncel bakiye</div>
          <div
            className={`num text-2xl font-semibold ${bal > 0 ? "text-success" : bal < 0 ? "text-destructive" : ""}`}
          >
            {money(Math.abs(bal), p.currency)}
          </div>
          <div className="text-xs text-muted-foreground">
            {bal > 0 ? "Alacak (bize borçlu)" : bal < 0 ? "Borç (bizim borcumuz)" : "Bakiye yok"}
            {Number(p.credit_limit) > 0 && ` · Limit ${money(p.credit_limit, p.currency)}`}
            {over && <span className="ml-1 text-destructive">· limit aşıldı</span>}
          </div>
        </div>
        {showDocs && (
          <>
            <Mini label="Açık alacak faturaları" value={money(open.openReceivable)} />
            <Mini label="Açık borç faturaları" value={money(open.openPayable)} />
            <Mini
              label="Vadesi geçen"
              value={money(open.overdue)}
              tone={open.overdue > 0 ? "text-destructive" : ""}
            />
            <Mini label="Açık belge" value={String(open.openCount)} />
          </>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button asChild size="sm" variant="outline" onClick={onNavigate}>
          <Link to="/cariler/$id" params={{ id: p.id }}>
            <ScrollText className="mr-2 size-4" />
            Tam ekstre
          </Link>
        </Button>
        {can("documents.create") && (
          <Button asChild size="sm" variant="outline" onClick={onNavigate}>
            <Link to="/faturalar/yeni" search={{ tur: newDocTypeFor(p.type), cari: p.id }}>
              <FileText className="mr-2 size-4" />
              Yeni belge
            </Link>
          </Button>
        )}
        {can("payments.manage") && (
          <Button asChild size="sm" variant="outline" onClick={onNavigate}>
            <Link to="/tahsilatlar">Tahsilat / ödeme</Link>
          </Button>
        )}
      </div>
      <Tabs defaultValue={showDocs ? "docs" : showFinance ? "finance" : "notes"}>
          <TabsList className="w-full">
            {showDocs && (
              <TabsTrigger value="docs" className="flex-1">
                Belgeler
              </TabsTrigger>
            )}
            {showFinance && (
              <TabsTrigger value="finance" className="flex-1">
                Finans
              </TabsTrigger>
            )}
            {showDocs && (
              <TabsTrigger value="lines" className="flex-1">
                Ürün & stok
              </TabsTrigger>
            )}
            <TabsTrigger value="notes" className="flex-1">
              Notlar
            </TabsTrigger>
          </TabsList>
          <TabsContent value="notes">
            <PartnerNotes companyId={companyId!} partnerId={p.id} />
          </TabsContent>
          {showDocs && (
            <TabsContent value="docs">
              <DocsTab companyId={companyId!} partnerId={p.id} onNavigate={onNavigate} />
            </TabsContent>
          )}
          {showFinance && (
            <TabsContent value="finance">
              <FinanceTab companyId={companyId!} partnerId={p.id} />
            </TabsContent>
          )}
          {showDocs && (
            <TabsContent value="lines">
              <LinesTab companyId={companyId!} partnerId={p.id} />
            </TabsContent>
          )}
        </Tabs>
      {!showDocs && !showFinance && (
        <p className="rounded-md border border-dashed p-4 text-sm text-muted-foreground">
          Belge ve finans geçmişini görme yetkiniz yok.
        </p>
      )}
    </div>
  );
}

function Mini({ label, value, tone = "" }: { label: string; value: string; tone?: string }) {
  return (
    <div className="rounded-lg border p-3">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className={`num font-semibold ${tone}`}>{value}</div>
    </div>
  );
}

function Pager({
  page,
  setPage,
  hasMore,
  fetching,
}: {
  page: number;
  setPage: (n: number) => void;
  hasMore: boolean;
  fetching: boolean;
}) {
  if (page === 0 && !hasMore) return null;
  return (
    <div className="flex items-center justify-between pt-2 text-xs text-muted-foreground">
      <Button
        size="sm"
        variant="ghost"
        disabled={page === 0 || fetching}
        onClick={() => setPage(page - 1)}
      >
        Önceki
      </Button>
      <span>Sayfa {page + 1}</span>
      <Button
        size="sm"
        variant="ghost"
        disabled={!hasMore || fetching}
        onClick={() => setPage(page + 1)}
      >
        Sonraki
      </Button>
    </div>
  );
}

function State({
  loading,
  error,
  empty,
  text,
}: {
  loading: boolean;
  error: unknown;
  empty: boolean;
  text: string;
}) {
  if (loading)
    return (
      <div className="space-y-2 pt-3">
        <Skeleton className="h-10" />
        <Skeleton className="h-10" />
        <Skeleton className="h-10" />
      </div>
    );
  if (error)
    return (
      <p role="alert" className="pt-3 text-sm text-destructive">
        {errMsg(error)}
      </p>
    );
  if (empty) return <p className="pt-3 text-sm text-muted-foreground">{text}</p>;
  return null;
}

function DocsTab({
  companyId,
  partnerId,
  onNavigate,
}: {
  companyId: string;
  partnerId: string;
  onNavigate: () => void;
}) {
  const [page, setPage] = useState(0);
  const q = useQuery(partnerDocumentsQuery(companyId, partnerId, page));
  const rows = q.data?.rows ?? [];
  return (
    <div>
      <State
        loading={q.isLoading}
        error={q.error}
        empty={!rows.length}
        text="Bu cariye ait belge yok."
      />
      <div className="divide-y">
        {rows.map((d) => {
          const rest = Number(d.grand_total) - Number(d.paid_amount);
          return (
            <Link
              key={d.id}
              to="/faturalar/$id"
              params={{ id: d.id }}
              onClick={onNavigate}
              className="flex items-center justify-between gap-3 py-2.5 text-sm hover:bg-muted/50"
            >
              <div className="min-w-0">
                <div className="font-mono font-medium">{d.doc_number}</div>
                <div className="text-xs text-muted-foreground">
                  {DOC_TYPE_LABEL[d.type]} · {dateTime(d.doc_date)}
                </div>
              </div>
              <div className="text-right">
                <div className="num">{money(d.grand_total, d.currency)}</div>
                <div className="flex items-center justify-end gap-1">
                  <Badge
                    variant={d.status === "cancelled" ? "destructive" : "secondary"}
                    className="text-[10px]"
                  >
                    {DOC_STATUS_LABEL[d.status] ?? d.status}
                  </Badge>
                  {["approved", "partially_paid"].includes(d.status) && rest > 0 && (
                    <span className="num text-xs text-warning-foreground">kalan {money(rest)}</span>
                  )}
                </div>
              </div>
            </Link>
          );
        })}
      </div>
      <Pager page={page} setPage={setPage} hasMore={!!q.data?.hasMore} fetching={q.isFetching} />
    </div>
  );
}

function FinanceTab({ companyId, partnerId }: { companyId: string; partnerId: string }) {
  const [page, setPage] = useState(0);
  const q = useQuery(partnerTransactionsQuery(companyId, partnerId, page));
  const rows = q.data?.rows ?? [];
  return (
    <div>
      <State
        loading={q.isLoading}
        error={q.error}
        empty={!rows.length}
        text="Tahsilat veya ödeme hareketi yok."
      />
      <div className="divide-y">
        {rows.map((t) => {
          const inflow = TX_INFLOW.has(t.type);
          return (
            <div
              key={t.id}
              className={`flex items-center justify-between gap-3 py-2.5 text-sm ${t.status === "cancelled" ? "line-through opacity-50" : ""}`}
            >
              <div className="flex min-w-0 items-center gap-2">
                {inflow ? (
                  <ArrowDownLeft className="size-4 shrink-0 text-success" />
                ) : (
                  <ArrowUpRight className="size-4 shrink-0 text-destructive" />
                )}
                <div className="min-w-0">
                  <div>
                    {TX_TYPE_LABEL[t.type]} · {t.accounts?.name}
                  </div>
                  <div className="truncate text-xs text-muted-foreground">
                    {t.description || dateTime(t.transaction_date)}
                  </div>
                </div>
              </div>
              <span className={`num ${inflow ? "text-success" : "text-destructive"}`}>
                {inflow ? "+" : "-"}
                {money(t.amount, t.currency)}
              </span>
            </div>
          );
        })}
      </div>
      <Pager page={page} setPage={setPage} hasMore={!!q.data?.hasMore} fetching={q.isFetching} />
    </div>
  );
}

function LinesTab({ companyId, partnerId }: { companyId: string; partnerId: string }) {
  const [page, setPage] = useState(0);
  const q = useQuery(partnerLinesQuery(companyId, partnerId, page));
  const docs = q.data?.docs ?? [];
  return (
    <div className="space-y-3">
      <State
        loading={q.isLoading}
        error={q.error}
        empty={!docs.length}
        text="Bu cariye ait onaylı satış/alış belgesi veya ürün hareketi yok. Belgeler onaylandığında ürün geçmişi burada görünür."
      />
      {docs.map((d) => {
        const items = q.data!.items.filter((i) => i.document_id === d.id);
        const moves = q.data!.moves.filter((m) => m.document_id === d.id);
        return (
          <div key={d.id} className="rounded-lg border p-3 text-sm">
            <div className="mb-1 flex justify-between text-xs text-muted-foreground">
              <span className="font-mono">
                {d.doc_number} · {DOC_TYPE_LABEL[d.type]}
              </span>
              <span>{dateTime(d.doc_date)}</span>
            </div>
            {items.length ? (
              items.map((i) => (
                <div key={i.id} className="flex justify-between gap-3">
                  <span className="truncate">
                    {i.product_name_snapshot}
                    <span className="ml-1 font-mono text-xs text-muted-foreground">
                      {i.product_sku_snapshot}
                    </span>
                  </span>
                  <span className="num shrink-0">
                    {qty(i.quantity)} × {money(i.unit_price)}
                  </span>
                </div>
              ))
            ) : (
              <div className="text-xs text-muted-foreground">Kalem yok.</div>
            )}
            {moves.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1">
                {moves.map((m) => (
                  <Badge key={m.id} variant="outline" className="num text-[10px]">
                    {STOCK_TYPE_LABEL[m.type]} {Number(m.quantity) > 0 ? "+" : ""}
                    {qty(m.quantity)} {m.products?.sku}
                  </Badge>
                ))}
              </div>
            )}
          </div>
        );
      })}
      <Pager page={page} setPage={setPage} hasMore={!!q.data?.hasMore} fetching={q.isFetching} />
    </div>
  );
}

/** Compact trigger for lists and POS. */
export function Partner360Button({ id, label }: { id: string; label?: string }) {
  const open = usePartner360();
  return label ? (
    <Button type="button" variant="outline" onClick={() => open(id)}>
      <UserRound className="mr-2 size-4" />
      {label}
    </Button>
  ) : (
    <Button
      type="button"
      size="icon"
      variant="ghost"
      aria-label="Müşteri 360°"
      title="Müşteri 360°"
      onClick={() => open(id)}
    >
      <UserRound className="size-4" />
    </Button>
  );
}
