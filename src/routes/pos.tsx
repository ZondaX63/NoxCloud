import { useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/AppShell";
import { useCompanyId } from "@/lib/company";
import { financeHead, useFinanceData } from "@/lib/finance";
import { calcTotals, errMsg, money, newOperationKey } from "@/lib/format";
import { useLatestRates } from "@/lib/fx";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { productPricing } from "@/lib/product-pricing";
import { Trash2 } from "lucide-react";

export const Route = createFileRoute("/pos")({
  head: () => financeHead("POS Satış", "Hızlı perakende satış, stok düşümü ve anında tahsilat."),
  component: () => (
    <AppShell title="POS Satış">
      <Page />
    </AppShell>
  ),
});
function Page() {
  const cid = useCompanyId();
  const f = useFinanceData();
  const rates = useLatestRates();
  const qc = useQueryClient();
  const nav = useNavigate();
  const [search, setSearch] = useState("");
  const [cart, setCart] = useState<any[]>([]);
  const [partner, setPartner] = useState("");
  const [account, setAccount] = useState("");
  const [key, setKey] = useState(newOperationKey);
  const [busy, setBusy] = useState(false);
  const products = useQuery({
    queryKey: ["pos-products", cid, search],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("search_products", {
        _company_id: cid,
        _q: search,
      });
      if (error) throw error;
      return data.filter((p) => p.is_active);
    },
  });
  const totals = calcTotals(
    cart.map((x) => ({
      quantity: x.quantity,
      unit_price: x.unit_price,
      discount_rate: 0,
      vat_rate: Number(x.vat_rate),
    })),
  );
  function add(p: any) {
    const unit = productPricing(p, rates.data).sale;
    if (unit == null) {
      toast.error("Bu ürün için güncel kur yok");
      return;
    }
    setCart((c) =>
      c.some((x) => x.product_id === p.id)
        ? c.map((x) => (x.product_id === p.id ? { ...x, quantity: x.quantity + 1 } : x))
        : [
            ...c,
            {
              product_id: p.id,
              name: p.name,
              quantity: 1,
              unit_price: Math.round(unit * 100) / 100,
              vat_rate: p.vat_rate,
            },
          ],
    );
    setKey(newOperationKey());
  }
  async function checkout() {
    setBusy(true);
    try {
      const { data, error } = await supabase.rpc("pos_checkout", {
        _company_id: cid,
        _partner_id: partner,
        _account_id: account,
        _items: cart.map(({ name, ...x }) => ({ ...x, discount_rate: 0 })),
        _operation_key: key,
      });
      if (error) throw error;
      toast.success("Satış tamamlandı");
      setCart([]);
      setKey(newOperationKey());
      await qc.invalidateQueries();
      nav({ to: "/faturalar/$id", params: { id: data } });
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
      <div className="space-y-3">
        <Input
          aria-label="Ürün ara"
          placeholder="Ad, SKU, barkod veya OEM"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        {(products.error || f.error || rates.error) && (
          <p role="alert" className="text-destructive">
            {errMsg(products.error || f.error || rates.error)}
          </p>
        )}
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {products.data?.map((p) => (
            <Button
              variant="outline"
              key={p.id}
              onClick={() => add(p)}
              className="h-auto flex-col items-start whitespace-normal rounded-lg bg-card p-4 text-left"
            >
              <div className="font-medium">{p.name}</div>
              <div className="text-xs text-muted-foreground">
                {p.sku} · Stok {p.quantity}
              </div>
              <div className="num mt-2">{money(productPricing(p, rates.data).sale)}</div>
            </Button>
          ))}
        </div>
      </div>
      <aside className="space-y-4 rounded-xl border bg-card p-4">
        <h2 className="font-medium">Sepet</h2>
        {cart.map((x) => (
          <div key={x.product_id} className="flex items-center gap-2">
            <span className="flex-1 text-sm">{x.name}</span>
            <Input
              aria-label={`${x.name} adet`}
              className="w-20"
              type="number"
              min="0.001"
              step="0.001"
              value={x.quantity}
              onChange={(e) => {
                setCart((c) =>
                  c.map((y) =>
                    y.product_id === x.product_id ? { ...y, quantity: Number(e.target.value) } : y,
                  ),
                );
                setKey(newOperationKey());
              }}
            />
            <Button
              variant="ghost"
              size="icon"
              title="Sepetten çıkar"
              onClick={() => {
                setCart((c) => c.filter((y) => y.product_id !== x.product_id));
                setKey(newOperationKey());
              }}
            >
              <Trash2 />
            </Button>
          </div>
        ))}
        <Select
          value={partner}
          onValueChange={(v) => {
            setPartner(v);
            setKey(newOperationKey());
          }}
        >
          <SelectTrigger>
            <SelectValue placeholder="Müşteri / Perakende cari" />
          </SelectTrigger>
          <SelectContent>
            {f.data?.partners.map((p) => (
              <SelectItem key={p.id} value={p.id}>
                {p.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select
          value={account}
          onValueChange={(v) => {
            setAccount(v);
            setKey(newOperationKey());
          }}
        >
          <SelectTrigger>
            <SelectValue placeholder="Tahsilat hesabı" />
          </SelectTrigger>
          <SelectContent>
            {f.data?.accounts.map((a) => (
              <SelectItem key={a.id} value={a.id}>
                {a.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <div className="flex justify-between text-lg font-semibold">
          <span>Toplam</span>
          <span className="num">{money(totals.grand)}</span>
        </div>
        <Button
          className="w-full"
          disabled={
            busy || !cart.length || !partner || !account || cart.some((x) => !(x.quantity > 0))
          }
          onClick={checkout}
        >
          Satışı tamamla
        </Button>
      </aside>
    </div>
  );
}
