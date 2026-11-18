import { SortHead } from "@/components/SortHead";
import { sortRows, type SortState } from "@/lib/sorting";
import { matchesAll } from "@/lib/search";
import { useState, useEffect, useMemo, useDeferredValue } from "react";
import { ListPagination, usePagination } from "@/components/ListPagination";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Search, Pencil, ArrowUpDown, Tags, Trash2 } from "lucide-react";
import { safeDelete } from "@/lib/safe-delete";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { AppShell } from "@/components/AppShell";
import { Can } from "@/lib/permissions";
import { useCompanyId } from "@/lib/company";
import { errMsg, money, newOperationKey, qty } from "@/lib/format";
import { useLatestRates } from "@/lib/fx";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

import { ProductDialog } from "@/components/products/ProductDialog";
import { CatalogDialog } from "@/components/products/CatalogDialog";
import { ProductExcel } from "@/components/products/ProductExcel";
import { productPricing } from "@/lib/product-pricing";
type Product = Tables<"products">;

export const Route = createFileRoute("/urunler")({
  head: () => ({
    meta: [
      { title: "Ürün & Stok | Nox Cloud" },
      {
        name: "description",
        content: "Ürünleri SKU, barkod veya OEM koduyla arayın; stok ve fiyatları yönetin.",
      },
      { property: "og:title", content: "Ürün & Stok | Nox Cloud" },
      {
        property: "og:description",
        content: "Ürünleri SKU, barkod veya OEM koduyla arayın; stok ve fiyatları yönetin.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  validateSearch: (s: Record<string, unknown>): { q?: string } => (typeof s["q"] === "string" && s["q"] ? { q: s["q"] } : {}),
  component: ProductsRoute,
});

function ProductsRoute() {
  const [editing, setEditing] = useState<Product | "new" | null>(null);
  return (
    <AppShell
      title="Ürün & Stok"
      actions={
        <Can perm="products.edit">
          <Button onClick={() => setEditing("new")}>
            <Plus className="mr-1 h-4 w-4" />
            Yeni ürün
          </Button>
        </Can>
      }
    >
      <ProductsPage editing={editing} setEditing={setEditing} />
    </AppShell>
  );
}

function ProductsPage({
  editing,
  setEditing,
}: {
  editing: Product | "new" | null;
  setEditing: (p: Product | "new" | null) => void;
}) {
  const companyId = useCompanyId();
  const qcDel = useQueryClient();
  const initialQ = Route.useSearch().q ?? "";
  const [q, setQ] = useState(initialQ);
  useEffect(() => setQ(initialQ), [initialQ]);
  const [adjusting, setAdjusting] = useState<Product | null>(null);
  const [catalogOpen, setCatalogOpen] = useState(false);
  const [tab, setTab] = useState("all");
  const [brand, setBrand] = useState("all");
  const [category, setCategory] = useState("all");
  const [status, setStatus] = useState("all");
  const [min, setMin] = useState("");
  const [max, setMax] = useState("");
  const rates = useLatestRates();
  const list = useQuery({
    queryKey: ["product-catalog", companyId],
    queryFn: async () => {
      const rows: Product[] = [];
      for (let offset = 0; ; offset += 1000) {
        const { data, error } = await supabase
          .from("products")
          .select("*")
          .eq("company_id", companyId)
          .order("id")
          .range(offset, offset + 999);
        if (error) throw error;
        rows.push(...data);
        if (data.length < 1000) break;
      }
      return rows;
    },
  });
  const codes = useQuery({
    queryKey: ["product-list-codes", companyId],
    queryFn: async () => {
      const rows: { product_id: string; code: string }[] = [];
      for (const table of ["product_oem_codes", "product_cross_codes"] as const) {
        for (let offset = 0; ; offset += 1000) {
          const { data, error } = await supabase
            .from(table)
            .select("product_id,code")
            .eq("company_id", companyId)
            .order("id")
            .range(offset, offset + 999);
          if (error) throw error;
          rows.push(...data);
          if (data.length < 1000) break;
        }
      }
      return rows;
    },
  });
  const products = useMemo(() => list.data ?? [], [list.data]);
  const prices = useMemo(
    () => new Map(products.map((p) => [p.id, productPricing(p, rates.data)])),
    [products, rates.data],
  );
  const codeMap = useMemo(() => {
    const m = new Map<string, string[]>();
    for (const c of codes.data ?? []) {
      const arr = m.get(c.product_id) ?? [];
      arr.push(c.code);
      m.set(c.product_id, arr);
    }
    return m;
  }, [codes.data]);
  const dq = useDeferredValue(q);
  const low = (p: Product) => Number(p.quantity) <= Number(p.critical_stock_level);
  const visible = useMemo(() => products.filter((p) => {
    const price = prices.get(p.id);
    const query = dq.trim().toLocaleLowerCase("tr-TR");
    const norm = dq.replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
    const matches =
      !query ||
      matchesAll(`${p.name} ${p.sku} ${p.barcode ?? ""}`, query) ||
      (!!norm &&
        (codeMap.get(p.id) ?? []).some((c) =>
          c.replace(/[^a-zA-Z0-9]/g, "").toUpperCase().includes(norm),
        ));
    return (
      matches &&
      (brand === "all" || p.brand === brand) &&
      (category === "all" || p.category === category) &&
      (status === "all" || p.is_active === (status === "active")) &&
      (!min || (price?.sale !== null && Number(price?.sale) >= Number(min))) &&
      (!max || (price?.sale !== null && Number(price?.sale) <= Number(max))) &&
      (tab === "all" ||
        (tab === "auto" && p.pricing_mode === "auto") ||
        (tab === "manual" && p.pricing_mode === "manual") ||
        (tab === "nocost" && Number(p.purchase_price) === 0) ||
        (tab === "incomplete" && (!p.barcode || !p.brand || !p.category)) ||
        (tab === "low" && low(p)))
    );
  }), [products, prices, codeMap, dq, brand, category, status, min, max, tab]);
  const [sort, setSort] = useState<SortState<"name" | "quantity" | "sale" | "cost" | "created">>({ key: "name", dir: "asc" });
  const sorted = useMemo(() => sortRows(visible, (p) => {
    const pr = prices.get(p.id);
    return sort.key === "name" ? p.name : sort.key === "quantity" ? Number(p.quantity) : sort.key === "sale" ? pr?.sale ?? null : sort.key === "cost" ? pr?.cost ?? null : p.created_at;
  }, sort.dir), [visible, prices, sort]);
  const pg = usePagination(sorted, `${dq}|${brand}|${category}|${status}|${min}|${max}|${tab}|${sort.key}|${sort.dir}`, 25);
  const values = [
    { label: "Toplam ürün", value: String(products.length) },
    {
      label: "Otomatik fiyatlı",
      value: String(products.filter((p) => p.pricing_mode === "auto").length),
    },
    {
      label: "Maliyet bilgisi olmayan",
      value: String(products.filter((p) => !Number(p.purchase_price)).length),
    },
    { label: "Kritik / sıfır stok", value: String(products.filter(low).length) },
    {
      label: "Tahmini stok değeri",
      value: rates.isLoading
        ? "…"
        : money(
            products.reduce((v, p) => v + (prices.get(p.id)?.cost ?? 0) * Number(p.quantity), 0),
          ),
    },
    {
      label: "Potansiyel satış tutarı",
      value: rates.isLoading
        ? "…"
        : money(
            products.reduce((v, p) => v + (prices.get(p.id)?.sale ?? 0) * Number(p.quantity), 0),
          ),
    },
  ];
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="outline" onClick={() => setCatalogOpen(true)}>
          <Tags className="size-4" />
          Marka & Kategori
        </Button>
        <ProductExcel products={products} />
      </div>
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-3 2xl:grid-cols-6">
        {values.map((x) => (
          <div key={x.label} className="rounded-lg border bg-card p-4">
            <div className="text-xs text-muted-foreground">{x.label}</div>
            <div className="num mt-2 break-words text-lg font-semibold">
              {list.isLoading ? "…" : x.value}
            </div>
          </div>
        ))}
      </div>
      {products.some((p) => prices.get(p.id)?.cost === null || prices.get(p.id)?.sale === null) && (
        <p role="alert" className="text-sm text-warning">
          Kur bulunamayan ürünler değer toplamlarına dahil edilmedi.
        </p>
      )}
      <div className="flex flex-wrap gap-1 border-b pb-2">
        {[
          ["all", "Tümü"],
          ["auto", "Otomatik fiyatlı"],
          ["manual", "Manuel fiyatlı"],
          ["nocost", "Maliyeti olmayan"],
          ["incomplete", "Eksik bilgili"],
          ["low", "Stok uyarısı"],
        ].map(([v, l]) => (
          <Button
            key={v}
            variant={tab === v ? "secondary" : "ghost"}
            size="sm"
            onClick={() => setTab(v ?? "all")}
          >
            {l}
          </Button>
        ))}
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-6">
        <div className="relative xl:col-span-2">
          <Search className="absolute left-3 top-2.5 size-4 text-muted-foreground" />
          <Input
            aria-label="Ürün ara"
            className="pl-9"
            placeholder="Ad, SKU, barkod veya OEM…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
        {[
          ["Marka", brand, setBrand, products.map((p) => p.brand)],
          ["Kategori", category, setCategory, products.map((p) => p.category)],
        ].map(([label, value, setter, items]) => (
          <Select
            key={String(label)}
            value={String(value)}
            onValueChange={setter as (v: string) => void}
          >
            <SelectTrigger aria-label={String(label)}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Tüm {String(label).toLocaleLowerCase("tr-TR")}lar</SelectItem>
              {Array.from(new Set(items as (string | null)[]))
                .filter((x): x is string => !!x)
                .sort()
                .map((x) => (
                  <SelectItem key={x} value={x}>
                    {x}
                  </SelectItem>
                ))}
            </SelectContent>
          </Select>
        ))}
        <Select value={status} onValueChange={setStatus}>
          <SelectTrigger aria-label="Durum">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Tüm durumlar</SelectItem>
            <SelectItem value="active">Aktif</SelectItem>
            <SelectItem value="inactive">Pasif</SelectItem>
          </SelectContent>
        </Select>
        <div className="flex gap-2">
          <Input
            aria-label="En düşük fiyat"
            placeholder="Min ₺"
            type="number"
            min="0"
            value={min}
            onChange={(e) => setMin(e.target.value)}
          />
          <Input
            aria-label="En yüksek fiyat"
            placeholder="Maks ₺"
            type="number"
            min="0"
            value={max}
            onChange={(e) => setMax(e.target.value)}
          />
        </div>
      </div>
      {(list.error || codes.error || rates.error) && (
        <p role="alert" className="text-destructive">
          {errMsg(list.error || codes.error || rates.error)}
        </p>
      )}
      <div className="rounded-lg border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <SortHead label="Ürün" k="name" sort={sort} onSort={setSort} />
              <SortHead label="Stok" k="quantity" sort={sort} onSort={setSort} firstDir="desc" className="text-right" />
              <SortHead label="Satış fiyatı" k="sale" sort={sort} onSort={setSort} firstDir="desc" className="text-right" />
              <SortHead label="Maliyet" k="cost" sort={sort} onSort={setSort} firstDir="desc" className="text-right" />
              <TableHead className="text-right">Kâr</TableHead>
              <TableHead>Durum</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {pg.rows.map((p) => {
              const price = prices.get(p.id);
              const oem = codeMap.get(p.id);
              return (
                <TableRow key={p.id}>
                  <TableCell className="min-w-52">
                    <div className="font-medium">{p.name}</div>
                    <div className="num text-xs text-muted-foreground">
                      {p.sku}
                      {p.barcode && ` · ${p.barcode}`}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {[p.brand, p.category, p.shelf_location].filter(Boolean).join(" · ")}
                    </div>
                    {!!oem?.length && (
                      <div
                        className="num mt-1 max-w-72 truncate text-xs text-muted-foreground"
                        title={oem.join(" · ")}
                      >
                        OEM: {oem.join(" · ")}
                      </div>
                    )}
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-right">
                    <div className={`num ${low(p) ? "text-destructive" : ""}`}>
                      {qty(p.quantity)} {p.unit}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {low(p) ? "Kritik stok" : "Normal stok"}
                    </div>
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-right">
                    <div className="num">
                      {price?.sale === null ? "Kur yok" : money(price?.sale)}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {p.pricing_mode === "auto"
                        ? `Maliyet × (1 + %${p.target_profit_percent})`
                        : "Manuel kart fiyatı"}{" "}
                      · KDV %{p.vat_rate}
                    </div>
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-right">
                    <div className="num">
                      {price?.cost === null ? "Kur yok" : money(price?.cost)}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      Referans maliyet · {p.cost_currency}
                    </div>
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-right">
                    <div
                      className={`num ${(price?.profit ?? 0) < 0 ? "text-destructive" : "text-success"}`}
                    >
                      {price?.profit == null ? "—" : money(price.profit)}
                    </div>
                    <div className="num text-xs text-muted-foreground">
                      {price?.markup == null ? "—" : `%${price.markup.toFixed(2)} / maliyet`}
                    </div>
                  </TableCell>
                  <TableCell>
                    <Badge variant={p.pricing_mode === "auto" ? "secondary" : "outline"}>
                      {p.pricing_mode === "auto" ? "Otomatik fiyat" : "Manuel fiyat"}
                    </Badge>
                    {!p.is_active && <Badge variant="outline">Pasif</Badge>}
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    <Button
                      size="icon"
                      variant="ghost"
                      aria-label={`${p.name} stok hareketi`}
                      onClick={() => setAdjusting(p)}
                    >
                      <ArrowUpDown className="size-4" />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      aria-label={`${p.name} düzenle`}
                      onClick={() => setEditing(p)}
                    >
                      <Pencil className="size-4" />
                    </Button>
                    <Button size="icon" variant="ghost" className="text-destructive" aria-label={`${p.name} sil`} onClick={async () => { if (await safeDelete("product", p.id, p.name)) qcDel.invalidateQueries(); }}>
                      <Trash2 className="size-4" />
                    </Button>
                  </TableCell>
                </TableRow>
              );
            })}
            {!visible.length && (
              <TableRow>
                <TableCell colSpan={7} className="py-10 text-center text-muted-foreground">
                  {list.isLoading
                    ? "Ürünler yükleniyor…"
                    : q
                      ? "Eşleşen ürün yok."
                      : "Ürün bulunamadı."}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
      <ListPagination {...pg} />
      <div className="text-xs text-muted-foreground">
        {visible.length} / {products.length} ürün
      </div>
      {editing && (
        <ProductDialog
          product={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
        />
      )}
      {adjusting && <StockDialog product={adjusting} onClose={() => setAdjusting(null)} />}
      {catalogOpen && <CatalogDialog onClose={() => setCatalogOpen(false)} />}
    </div>
  );
}

function StockDialog({ product, onClose }: { product: Product; onClose: () => void }) {
  const companyId = useCompanyId();
  const qc = useQueryClient();
  const [opKey] = useState(newOperationKey);
  const [type, setType] = useState<"manual_in" | "manual_out" | "inventory_count">("manual_in");
  const [amount, setAmount] = useState("");
  const [desc, setDesc] = useState("");
  const [busy, setBusy] = useState(false);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const { error } = await supabase.rpc("stock_adjust", {
      _product_id: product.id,
      _type: type,
      _quantity: Number(amount),
      _description: desc,
      _operation_key: opKey,
    });
    setBusy(false);
    if (error) {
      toast.error(errMsg(error));
      return;
    }
    toast.success("Stok güncellendi");
    qc.invalidateQueries({ queryKey: ["products", companyId] });
    qc.invalidateQueries({ queryKey: ["product-catalog", companyId] });
    qc.invalidateQueries({ queryKey: ["critical-stock", companyId] });
    qc.invalidateQueries({ queryKey: ["recent-stock", companyId] });
    onClose();
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Stok hareketi · {product.name}</DialogTitle>
        </DialogHeader>
        <form onSubmit={save} className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Mevcut stok:{" "}
            <span className="num text-foreground">
              {qty(product.quantity)} {product.unit}
            </span>
          </p>
          <Field label="Hareket türü">
            <Select value={type} onValueChange={(v) => setType(v as typeof type)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="manual_in">Stok girişi</SelectItem>
                <SelectItem value="manual_out">Stok çıkışı</SelectItem>
                <SelectItem value="inventory_count">Sayım (yeni miktar)</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          <Field label={type === "inventory_count" ? "Sayılan miktar" : "Miktar"}>
            <Input
              type="number"
              step="0.001"
              min="0"
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </Field>
          <Field label="Açıklama">
            <Input value={desc} onChange={(e) => setDesc(e.target.value)} />
          </Field>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>
              Vazgeç
            </Button>
            <Button type="submit" disabled={busy}>
              Kaydet
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs">{label}</Label>
      {children}
    </div>
  );
}
