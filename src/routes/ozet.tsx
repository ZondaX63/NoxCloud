import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, ArrowDownLeft, ArrowUpRight, Wallet } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/AppShell";
import { DashboardOverview } from "@/components/DashboardOverview";
import { useCompanyId } from "@/lib/company";
import {
  ACCOUNT_TYPE_LABEL,
  STOCK_TYPE_LABEL,
  TX_INFLOW,
  TX_TYPE_LABEL,
  dateTime,
  money,
  qty,
} from "@/lib/format";
import { accountsQuery, partnerTotalsQuery } from "@/lib/queries";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

export const Route = createFileRoute("/ozet")({
  head: () => ({
    meta: [
      { title: "Özet | Nox Cloud" },
      {
        name: "description",
        content: "Kasa bakiyeleri, kritik stok uyarıları ve son hareketler tek ekranda.",
      },
      { property: "og:title", content: "Nox Cloud — Stok, satış ve finans platformu" },
      {
        property: "og:description",
        content: "Kasa bakiyeleri, kritik stok uyarıları ve son hareketler tek ekranda.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => (
    <AppShell title="Özet">
      <Dashboard />
    </AppShell>
  ),
});

function Dashboard() {
  const companyId = useCompanyId();

  const accounts = useQuery(accountsQuery(companyId, true));

  const critical = useQuery({
    queryKey: ["critical-stock", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("products")
        .select("id, sku, name, unit, quantity, critical_stock_level")
        .eq("company_id", companyId)
        .eq("is_active", true)
        .gt("critical_stock_level", 0)
        .limit(1000);
      if (error) throw error;
      return data
        .filter((p) => Number(p.quantity) <= Number(p.critical_stock_level))
        .sort((a, b) => Number(a.quantity) - Number(b.quantity));
    },
  });

  const partners = useQuery(partnerTotalsQuery(companyId));

  const txs = useQuery({
    queryKey: ["recent-tx", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("account_transactions")
        .select(
          "id, type, amount, currency, transaction_date, description, status, accounts!account_transactions_account_id_fkey(name)",
        )
        .eq("company_id", companyId)
        .order("created_at", { ascending: false })
        .limit(8);
      if (error) throw error;
      return data;
    },
  });

  const moves = useQuery({
    queryKey: ["recent-stock", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("stock_movements")
        .select("id, type, quantity, balance_after, movement_date, products(name, unit)")
        .eq("company_id", companyId)
        .order("created_at", { ascending: false })
        .limit(8);
      if (error) throw error;
      return data;
    },
  });

  const totalTry = (accounts.data ?? [])
    .filter((a) => a.currency === "TRY")
    .reduce((s, a) => s + Number(a.balance), 0);

  return (
    <div className="space-y-6">
      <DashboardOverview />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Toplam kasa + banka (TL)" value={money(totalTry)} />
        <Stat label="Alacaklar" value={money(partners.data?.receivable)} tone="success" />
        <Stat label="Borçlar" value={money(partners.data?.payable)} tone="destructive" />
        <Stat
          label="Kritik stoktaki ürün"
          value={String(critical.data?.length ?? 0)}
          tone={critical.data?.length ? "warning" : undefined}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2 text-base">
              <Wallet className="h-4 w-4" /> Kasa & banka bakiyeleri
            </CardTitle>
            <Link to="/kasa-banka" className="text-xs text-muted-foreground hover:underline">
              Tümü
            </Link>
          </CardHeader>
          <CardContent>
            {accounts.data?.length ? (
              <div className="grid gap-3 sm:grid-cols-2">
                {accounts.data.map((a) => (
                  <div key={a.id} className="rounded-lg border bg-background p-4">
                    <div className="text-xs text-muted-foreground">
                      {ACCOUNT_TYPE_LABEL[a.type]}
                    </div>
                    <div className="font-medium">{a.name}</div>
                    <div
                      className={`num mt-1 text-lg ${Number(a.balance) < 0 ? "text-destructive" : ""}`}
                    >
                      {money(a.balance, a.currency)}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <Empty
                text="Henüz kasa veya banka hesabı yok."
                link="/kasa-banka"
                linkText="Hesap ekle"
              />
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <AlertTriangle className="h-4 w-4 text-warning" /> Kritik stok
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {critical.data?.length ? (
              critical.data.slice(0, 10).map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between rounded-md border px-3 py-2 text-sm"
                >
                  <div className="min-w-0">
                    <div className="truncate font-medium">{p.name}</div>
                    <div className="num text-xs text-muted-foreground">{p.sku}</div>
                  </div>
                  <div className="num text-right text-xs">
                    <div
                      className={
                        Number(p.quantity) <= 0
                          ? "text-destructive font-semibold"
                          : "text-warning-foreground font-semibold"
                      }
                    >
                      {qty(p.quantity)} {p.unit}
                    </div>
                    <div className="text-muted-foreground">min {qty(p.critical_stock_level)}</div>
                  </div>
                </div>
              ))
            ) : (
              <p className="text-sm text-muted-foreground">Kritik seviyede ürün yok.</p>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Son kasa hareketleri</CardTitle>
          </CardHeader>
          <CardContent className="space-y-1">
            {txs.data?.length ? (
              txs.data.map((t) => {
                const inflow = TX_INFLOW.has(t.type);
                return (
                  <div
                    key={t.id}
                    className={`flex items-center justify-between border-b py-2 text-sm last:border-0 ${t.status === "cancelled" ? "opacity-50 line-through" : ""}`}
                  >
                    <div className="flex items-center gap-2">
                      {inflow ? (
                        <ArrowDownLeft className="h-4 w-4 text-success" />
                      ) : (
                        <ArrowUpRight className="h-4 w-4 text-destructive" />
                      )}
                      <div>
                        <div>
                          {TX_TYPE_LABEL[t.type]} · {t.accounts?.name}
                        </div>
                        <div className="text-xs text-muted-foreground">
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
              })
            ) : (
              <p className="text-sm text-muted-foreground">Hareket yok.</p>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Son stok hareketleri</CardTitle>
          </CardHeader>
          <CardContent className="space-y-1">
            {moves.data?.length ? (
              moves.data.map((m) => (
                <div
                  key={m.id}
                  className="flex items-center justify-between border-b py-2 text-sm last:border-0"
                >
                  <div>
                    <div>{m.products?.name}</div>
                    <div className="text-xs text-muted-foreground">{dateTime(m.movement_date)}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant="secondary">{STOCK_TYPE_LABEL[m.type]}</Badge>
                    <span
                      className={`num ${Number(m.quantity) > 0 ? "text-success" : "text-destructive"}`}
                    >
                      {Number(m.quantity) > 0 ? "+" : ""}
                      {qty(m.quantity)}
                    </span>
                  </div>
                </div>
              ))
            ) : (
              <p className="text-sm text-muted-foreground">Hareket yok.</p>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function Stat({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone?: "success" | "destructive" | "warning" | undefined;
}) {
  const color =
    tone === "success"
      ? "text-success"
      : tone === "destructive"
        ? "text-destructive"
        : tone === "warning"
          ? "text-warning"
          : "";
  return (
    <div className="rounded-xl border bg-card p-5">
      <div className="text-xs uppercase tracking-wide text-muted-foreground">{label}</div>
      <div className={`num mt-2 text-2xl font-semibold ${color}`}>{value}</div>
    </div>
  );
}

function Empty({ text, link, linkText }: { text: string; link: "/kasa-banka"; linkText: string }) {
  return (
    <div className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
      {text}{" "}
      <Link to={link} className="font-medium text-foreground underline">
        {linkText}
      </Link>
    </div>
  );
}
