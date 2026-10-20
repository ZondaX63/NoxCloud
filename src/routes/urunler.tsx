import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Search, Pencil, ArrowUpDown, X } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { AppShell } from "@/components/AppShell";
import { useCompanyId } from "@/lib/company";
import { errMsg, money, newOperationKey, qty } from "@/lib/format";
import { CURRENCIES, toTry, useLatestRates } from "@/lib/fx";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

type Product = Tables<"products">;

export const Route = createFileRoute("/urunler")({
  head: () => ({
    meta: [
      { title: "Ürün & Stok | NoxStock" },
      { name: "description", content: "Ürünleri SKU, barkod veya OEM koduyla arayın; stok ve fiyatları yönetin." },
      { property: "og:title", content: "Ürün & Stok | NoxStock" },
      { property: "og:description", content: "Ürünleri SKU, barkod veya OEM koduyla arayın; stok ve fiyatları yönetin." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ProductsRoute,
});

function ProductsRoute() {
  const [editing, setEditing] = useState<Product | "new" | null>(null);
  return (
    <AppShell title="Ürün & Stok" actions={<Button onClick={() => setEditing("new")}><Plus className="mr-1 h-4 w-4" />Yeni ürün</Button>}>
      <ProductsPage editing={editing} setEditing={setEditing} />
    </AppShell>
  );
}

function ProductsPage({ editing, setEditing }: { editing: Product | "new" | null; setEditing: (p: Product | "new" | null) => void }) {
  const companyId = useCompanyId();
  const [q, setQ] = useState("");
  const [adjusting, setAdjusting] = useState<Product | null>(null);
  const rates = useLatestRates();

  const list = useQuery({
    queryKey: ["products", companyId, q],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("search_products", { _company_id: companyId, _q: q });
      if (error) throw error;
      return data as Product[];
    },
  });

  return (
    <div className="space-y-4">
      <div className="relative max-w-md">
        <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
        <Input className="pl-9" placeholder="Ad, SKU, barkod veya OEM kodu ara…" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <div className="rounded-xl border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>SKU</TableHead>
              <TableHead>Ürün</TableHead>
              <TableHead className="text-right">Alış</TableHead>
              <TableHead className="text-right">Satış</TableHead>
              <TableHead className="text-right">KDV</TableHead>
              <TableHead className="text-right">Stok</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {list.data?.map((p) => {
              const low = Number(p.critical_stock_level) > 0 && Number(p.quantity) <= Number(p.critical_stock_level);
              return (
                <TableRow key={p.id}>
                  <TableCell className="num text-xs">{p.sku}<div className="text-muted-foreground">{p.barcode}</div></TableCell>
                  <TableCell>
                    <div className="font-medium">{p.name}</div>
                    <div className="text-xs text-muted-foreground">{[p.brand, p.shelf_location].filter(Boolean).join(" · ")}</div>
                  </TableCell>
                  <TableCell className="num text-right">{money(p.purchase_price, p.currency)}</TableCell>
                  <TableCell className="num text-right">{money(p.sale_price, p.currency)}{p.currency !== "TRY" && toTry(Number(p.sale_price), p.currency, rates.data) !== null && <div className="text-xs text-muted-foreground">≈ {money(toTry(Number(p.sale_price), p.currency, rates.data))}</div>}</TableCell>
                  <TableCell className="num text-right">%{Number(p.vat_rate)}</TableCell>
                  <TableCell className="text-right">
                    <span className={`num ${low ? "font-semibold text-destructive" : ""}`}>{qty(p.quantity)} {p.unit}</span>
                    {low && <Badge variant="outline" className="ml-2 border-warning text-warning">Kritik</Badge>}
                  </TableCell>
                  <TableCell className="text-right whitespace-nowrap">
                    <Button size="icon" variant="ghost" title="Stok hareketi" onClick={() => setAdjusting(p)}><ArrowUpDown className="h-4 w-4" /></Button>
                    <Button size="icon" variant="ghost" title="Düzenle" onClick={() => setEditing(p)}><Pencil className="h-4 w-4" /></Button>
                  </TableCell>
                </TableRow>
              );
            })}
            {list.data?.length === 0 && (
              <TableRow><TableCell colSpan={7} className="py-10 text-center text-muted-foreground">{q ? "Eşleşen ürün yok." : "Henüz ürün eklenmedi."}</TableCell></TableRow>
            )}
          </TableBody>
        </Table>
      </div>
      {editing && <ProductDialog product={editing === "new" ? null : editing} onClose={() => setEditing(null)} />}
      {adjusting && <StockDialog product={adjusting} onClose={() => setAdjusting(null)} />}
    </div>
  );
}

function ProductDialog({ product, onClose }: { product: Product | null; onClose: () => void }) {
  const companyId = useCompanyId();
  const qc = useQueryClient();
  const [f, setF] = useState({
    sku: product?.sku ?? "",
    barcode: product?.barcode ?? "",
    name: product?.name ?? "",
    brand: product?.brand ?? "",
    unit: product?.unit ?? "Adet",
    vat_rate: String(product?.vat_rate ?? 20),
    purchase_price: String(product?.purchase_price ?? 0),
    sale_price: String(product?.sale_price ?? 0),
    currency: product?.currency ?? "TRY",
    critical_stock_level: String(product?.critical_stock_level ?? 0),
    shelf_location: product?.shelf_location ?? "",
  });
  const [oemInput, setOemInput] = useState("");
  const [busy, setBusy] = useState(false);

  const oem = useQuery({
    queryKey: ["oem", product?.id],
    enabled: !!product,
    queryFn: async () => {
      const { data, error } = await supabase.from("product_oem_codes").select("id, code").eq("product_id", product!.id).order("code");
      if (error) throw error;
      return data;
    },
  });
  const [newCodes, setNewCodes] = useState<string[]>([]);

  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });

  function addCode() {
    const c = oemInput.trim();
    if (!c) return;
    if (!newCodes.includes(c) && !oem.data?.some((o) => o.code === c)) setNewCodes([...newCodes, c]);
    setOemInput("");
  }

  async function removeExisting(id: string) {
    const { error } = await supabase.from("product_oem_codes").delete().eq("id", id);
    if (error) { toast.error(errMsg(error)); return; }
    oem.refetch();
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const payload = {
      sku: f.sku.trim(),
      barcode: f.barcode.trim() || null,
      name: f.name.trim(),
      brand: f.brand.trim() || null,
      unit: f.unit.trim() || "Adet",
      vat_rate: Number(f.vat_rate),
      purchase_price: Number(f.purchase_price),
      sale_price: Number(f.sale_price),
      currency: f.currency,
      critical_stock_level: Number(f.critical_stock_level),
      shelf_location: f.shelf_location.trim() || null,
    };
    try {
      let id = product?.id;
      if (product) {
        const { error } = await supabase.from("products").update(payload).eq("id", product.id);
        if (error) throw error;
      } else {
        const { data, error } = await supabase.from("products").insert({ ...payload, company_id: companyId }).select("id").single();
        if (error) throw error;
        id = data.id;
      }
      if (newCodes.length) {
        const { error } = await supabase.from("product_oem_codes").insert(newCodes.map((code) => ({ code, product_id: id!, company_id: companyId })));
        if (error) throw error;
      }
      toast.success("Ürün kaydedildi");
      qc.invalidateQueries({ queryKey: ["products", companyId] });
      qc.invalidateQueries({ queryKey: ["critical-stock", companyId] });
      onClose();
    } catch (err) {
      const m = errMsg(err);
      toast.error(m.includes("duplicate") ? "Bu SKU veya barkod zaten kayıtlı" : m);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader><DialogTitle>{product ? "Ürünü düzenle" : "Yeni ürün"}</DialogTitle></DialogHeader>
        <form onSubmit={save} className="space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <Field label="SKU *"><Input required value={f.sku} onChange={set("sku")} /></Field>
            <Field label="Barkod"><Input value={f.barcode} onChange={set("barcode")} /></Field>
            <Field label="Birim"><Input value={f.unit} onChange={set("unit")} /></Field>
            <div className="col-span-2 sm:col-span-3"><Field label="Ürün adı *"><Input required value={f.name} onChange={set("name")} /></Field></div>
            <Field label="Marka"><Input value={f.brand} onChange={set("brand")} /></Field>
            <Field label="Raf yeri"><Input value={f.shelf_location} onChange={set("shelf_location")} /></Field>
            <Field label="KDV %">
              <Select value={f.vat_rate} onValueChange={(v) => setF({ ...f, vat_rate: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{["0", "1", "10", "20"].map((v) => <SelectItem key={v} value={v}>%{v}</SelectItem>)}</SelectContent>
              </Select>
            </Field>
            <Field label="Fiyat para birimi">
              <Select value={f.currency} onValueChange={(v) => setF({ ...f, currency: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{CURRENCIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
              </Select>
            </Field>
            <Field label="Alış fiyatı"><Input type="number" step="0.01" min="0" value={f.purchase_price} onChange={set("purchase_price")} /></Field>
            <Field label="Satış fiyatı"><Input type="number" step="0.01" min="0" value={f.sale_price} onChange={set("sale_price")} /></Field>
            <Field label="Kritik stok"><Input type="number" step="0.001" min="0" value={f.critical_stock_level} onChange={set("critical_stock_level")} /></Field>
          </div>
          <div className="space-y-2">
            <Label>OEM kodları</Label>
            <div className="flex gap-2">
              <Input placeholder="ör. 04465-02220" value={oemInput} onChange={(e) => setOemInput(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addCode(); } }} />
              <Button type="button" variant="secondary" onClick={addCode}>Ekle</Button>
            </div>
            <div className="flex flex-wrap gap-2">
              {oem.data?.map((o) => (
                <Badge key={o.id} variant="secondary" className="num gap-1">{o.code}<button type="button" onClick={() => removeExisting(o.id)}><X className="h-3 w-3" /></button></Badge>
              ))}
              {newCodes.map((c) => (
                <Badge key={c} variant="outline" className="num gap-1">{c}<button type="button" onClick={() => setNewCodes(newCodes.filter((x) => x !== c))}><X className="h-3 w-3" /></button></Badge>
              ))}
            </div>
          </div>
          {f.currency !== "TRY" && <p className="text-xs text-muted-foreground">Fiyatlar {f.currency} olarak saklanır; faturada güncel TCMB döviz satış kuruyla TL'ye çevrilir ve o kur faturaya sabitlenir.</p>}
          {!product && <p className="text-xs text-muted-foreground">Başlangıç stoğunu kayıttan sonra "Stok hareketi" ile girin; böylece her değişiklik kayıt altında kalır.</p>}
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>Vazgeç</Button>
            <Button type="submit" disabled={busy}>Kaydet</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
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
      _product_id: product.id, _type: type, _quantity: Number(amount), _description: desc, _operation_key: opKey,
    });
    setBusy(false);
    if (error) { toast.error(errMsg(error)); return; }
    toast.success("Stok güncellendi");
    qc.invalidateQueries({ queryKey: ["products", companyId] });
    qc.invalidateQueries({ queryKey: ["critical-stock", companyId] });
    qc.invalidateQueries({ queryKey: ["recent-stock", companyId] });
    onClose();
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader><DialogTitle>Stok hareketi · {product.name}</DialogTitle></DialogHeader>
        <form onSubmit={save} className="space-y-4">
          <p className="text-sm text-muted-foreground">Mevcut stok: <span className="num text-foreground">{qty(product.quantity)} {product.unit}</span></p>
          <Field label="Hareket türü">
            <Select value={type} onValueChange={(v) => setType(v as typeof type)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="manual_in">Stok girişi</SelectItem>
                <SelectItem value="manual_out">Stok çıkışı</SelectItem>
                <SelectItem value="inventory_count">Sayım (yeni miktar)</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          <Field label={type === "inventory_count" ? "Sayılan miktar" : "Miktar"}>
            <Input type="number" step="0.001" min="0" required value={amount} onChange={(e) => setAmount(e.target.value)} />
          </Field>
          <Field label="Açıklama"><Input value={desc} onChange={(e) => setDesc(e.target.value)} /></Field>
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
