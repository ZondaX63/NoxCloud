import { dateInputToIso } from "@/lib/format";
import { useMemo, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { AppShell } from "@/components/AppShell";
import { useCompanyId } from "@/lib/company";
import { RatesBar } from "@/components/RatesBar";
import { useLatestRates } from "@/lib/fx";
import {
  DOC_TYPE_LABEL,
  calcTotals,
  docSide,
  errMsg,
  money,
  newOperationKey,
  qty,
} from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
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

import { productPricing, discountedCost } from "@/lib/product-pricing";
type Product = Tables<"products">;
type Partner = Tables<"business_partners">;
const TYPES = Object.keys(DOC_TYPE_LABEL);

export const Route = createFileRoute("/faturalar_/yeni")({
  validateSearch: (s: Record<string, unknown>): { tur: string; cari?: string } => ({
    tur: typeof s["tur"] === "string" && TYPES.includes(s["tur"]) ? s["tur"] : "sale_invoice",
    ...(typeof s["cari"] === "string" && /^[0-9a-f-]{36}$/i.test(s["cari"])
      ? { cari: s["cari"] }
      : {}),
  }),
  head: () => ({
    meta: [
      { title: "Yeni Belge | Nox Cloud" },
      {
        name: "description",
        content: "Yeni alış/satış faturası, iade, sipariş veya teklif oluşturun.",
      },
      { property: "og:title", content: "Yeni Belge | Nox Cloud" },
      {
        property: "og:description",
        content: "Yeni alış/satış faturası, iade, sipariş veya teklif oluşturun.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: NewDocRoute,
});

function NewDocRoute() {
  return (
    <AppShell title="Yeni Belge">
      <NewDocForm />
    </AppShell>
  );
}

type Line = {
  key: string;
  product: Product;
  quantity: string;
  unit_price: string;
  discount_rate: string;
  discount_rate2: string;
  discount_rate3: string;
  discount_rate4: string;
  vat_rate: string;
};

function NewDocForm() {
  const companyId = useCompanyId();
  const { tur, cari } = Route.useSearch();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [type, setType] = useState(tur);
  const [partnerId, setPartnerId] = useState(cari ?? "");
  const [docDate, setDocDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [dueDate, setDueDate] = useState("");
  const [description, setDescription] = useState("");
  const [lines, setLines] = useState<Line[]>([]);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [opKey] = useState(newOperationKey);
  const side = docSide(type);
  const rates = useLatestRates();

  const partners = useQuery({
    queryKey: ["partners-all", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("business_partners")
        .select("*")
        .eq("company_id", companyId)
        .eq("is_active", true)
        .order("name")
        .limit(1000);
      if (error) throw error;
      return data as Partner[];
    },
  });
  const visiblePartners = (partners.data ?? []).filter(
    (p) => p.type === "both" || p.type === (side === "sale" ? "customer" : "supplier"),
  );
  const partner = visiblePartners.find((p) => p.id === partnerId);

  const products = useQuery({
    queryKey: ["products", companyId, q],
    enabled: q.trim().length > 0,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("search_products", {
        _company_id: companyId,
        _q: q,
      });
      if (error) throw error;
      return (data as Product[]).slice(0, 8);
    },
  });

  const [quickOpen, setQuickOpen] = useState(false);
  function addProduct(p: Product) {
    const costRate = p.cost_currency === "TRY" ? 1 : rates.data?.[p.cost_currency]?.rate;
    const unit =
      side === "sale"
        ? productPricing(p, rates.data).sale
        : costRate
          ? Math.round(discountedCost(p) * costRate * 100) / 100
          : null;
    if (unit === null) {
      toast.error("Fiyat için gerekli kur yok; önce kurları güncelleyin");
      return;
    }
    const disc = partner && side === "sale" ? Number(partner.discount1) : 0;
    setLines((ls) => [
      ...ls,
      {
        key: crypto.randomUUID(),
        product: p,
        quantity: "1",
        unit_price: String(unit),
        discount_rate: String(disc),
        discount_rate2: String(partner && side === "sale" ? Number(partner.discount2) : 0),
        discount_rate3: String(partner && side === "sale" ? Number(partner.discount3) : 0),
        discount_rate4: String(partner && side === "sale" ? Number(partner.discount4) : 0),
        vat_rate: String(p.vat_rate),
      },
    ]);
    setQ("");
  }
  const update = (key: string, k: keyof Line) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setLines((ls) => ls.map((l) => (l.key === key ? { ...l, [k]: e.target.value } : l)));

  const parsed = lines.map((l) => ({
    quantity: Number(l.quantity) || 0,
    unit_price: Number(l.unit_price) || 0,
    discount_rate: Number(l.discount_rate) || 0,
    discount_rate2: Number(l.discount_rate2) || 0,
    discount_rate3: Number(l.discount_rate3) || 0,
    discount_rate4: Number(l.discount_rate4) || 0,
    vat_rate: Number(l.vat_rate) || 0,
  }));
  const totals = useMemo(() => calcTotals(parsed), [JSON.stringify(parsed)]); // eslint-disable-line react-hooks/exhaustive-deps
  const affectsStock = [
    "sale_invoice",
    "purchase_invoice",
    "sales_return",
    "purchase_return",
  ].includes(type);

  async function save() {
    if (!partnerId) {
      toast.error("Cari seçin");
      return;
    }
    if (lines.length === 0) {
      toast.error("En az bir ürün ekleyin");
      return;
    }
    if (parsed.some((l) => [l.discount_rate, l.discount_rate2, l.discount_rate3, l.discount_rate4].some((rate) => !Number.isFinite(rate) || rate < 0 || rate > 100))) {
      toast.error("İskontolar 0 ile 100 arasında olmalı");
      return;
    }
    setBusy(true);
    const { data, error } = await supabase.rpc("document_create", {
      _company_id: companyId,
      _type: type as never,
      _business_partner_id: partnerId,
      _doc_date: dateInputToIso(docDate),
      _due_date: (dueDate ? new Date(`${dueDate}T23:59:59`).toISOString() : null) as never,
      _description: description,
      _items: lines.map((l, i) => ({ product_id: l.product.id, ...parsed[i] })),
      _operation_key: opKey,
      _approve: true,
    });
    setBusy(false);
    if (error) {
      toast.error(errMsg(error));
      return;
    }
    toast.success("Belge kaydedildi");
    qc.invalidateQueries();
    navigate({ to: "/faturalar/$id", params: { id: data as string } });
  }

  return (
    <div className="space-y-5">
      <RatesBar />
      <div className="grid gap-4 rounded-xl border bg-card p-5 md:grid-cols-4">
        <div className="space-y-1.5">
          <Label className="text-xs">Belge türü</Label>
          <Select
            value={type}
            onValueChange={(v) => {
              setType(v);
              setPartnerId("");
            }}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Object.entries(DOC_TYPE_LABEL).map(([k, v]) => (
                <SelectItem key={k} value={k}>
                  {v}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5 md:col-span-1">
          <Label className="text-xs">{side === "sale" ? "Müşteri" : "Tedarikçi"} *</Label>
          <Select value={partnerId} onValueChange={setPartnerId}>
            <SelectTrigger>
              <SelectValue placeholder="Cari seçin" />
            </SelectTrigger>
            <SelectContent>
              {visiblePartners.map((p) => (
                <SelectItem key={p.id} value={p.id}>
                  {p.name}
                </SelectItem>
              ))}
              {visiblePartners.length === 0 && (
                <div className="px-2 py-1.5 text-sm text-muted-foreground">
                  Önce Cari Hesaplar'dan kayıt ekleyin
                </div>
              )}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label className="text-xs">Belge tarihi</Label>
          <Input type="date" value={docDate} onChange={(e) => setDocDate(e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label className="text-xs">Vade tarihi</Label>
          <Input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
        </div>
        {partner && (
          <div className="text-xs text-muted-foreground md:col-span-4">
            Bakiye: <span className="num">{money(partner.balance)}</span>
            {Number(partner.credit_limit) > 0 && (
              <>
                {" "}
                · Kredi limiti: <span className="num">{money(partner.credit_limit)}</span>
              </>
            )}
            {side === "sale" && Number(partner.discount1) > 0 && (
              <> · Varsayılan iskontolar: {[partner.discount1, partner.discount2, partner.discount3, partner.discount4].map((d) => `%${Number(d)}`).join(" / ")}</>
            )}
            {side === "sale" &&
              type === "sale_invoice" &&
              Number(partner.credit_limit) > 0 &&
              Number(partner.balance) + totals.grand > Number(partner.credit_limit) && (
                <span className="ml-2 font-medium text-destructive">
                  Bu fatura ile kredi limiti aşılıyor
                </span>
              )}
          </div>
        )}
      </div>

      <div className="rounded-xl border bg-card">
        <div className="relative border-b p-4">
          <div className="flex gap-2">
          <Input
            placeholder="Ürün ekle: ad, SKU, barkod veya OEM kodu…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <Button type="button" variant="outline" onClick={() => setQuickOpen(true)}>Yeni ürün</Button>
          </div>
          {quickOpen && companyId && <QuickProduct companyId={companyId} initialName={q} onClose={() => setQuickOpen(false)} onCreated={(p) => { setQuickOpen(false); addProduct(p); }} />}
          {q.trim() && products.data && (
            <div className="absolute left-4 right-4 top-[60px] z-10 rounded-md border bg-popover shadow-md">
              {products.data.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => addProduct(p)}
                  className="flex w-full items-center justify-between px-3 py-2 text-left text-sm hover:bg-muted"
                >
                  <span>
                    <span className="font-mono text-xs text-muted-foreground">{p.sku}</span>{" "}
                    {p.name}
                  </span>
                  <span className="num text-xs text-muted-foreground">
                    Stok {qty(p.quantity)} ·{" "}
                    {money(
                      side === "sale"
                        ? productPricing(p, rates.data).sale
                        : discountedCost(p) *
                            (p.cost_currency === "TRY"
                              ? 1
                              : (rates.data?.[p.cost_currency]?.rate ?? 0)),
                    )}
                  </span>
                </button>
              ))}
              {products.data.length === 0 && (
                <div className="px-3 py-2 text-sm text-muted-foreground">Ürün bulunamadı</div>
              )}
            </div>
          )}
        </div>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Ürün</TableHead>
              <TableHead className="w-24">Miktar</TableHead>
              <TableHead className="w-32">Birim fiyat</TableHead>
              <TableHead className="min-w-72">İskonto %</TableHead>
              <TableHead className="w-24">KDV %</TableHead>
              <TableHead className="text-right">Tutar</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {lines.map((l, i) => {
              const pl = parsed[i];
              if (!pl) return null;
              const t = calcTotals([pl]);
              const short =
                affectsStock &&
                (type === "sale_invoice" || type === "purchase_return") &&
                pl.quantity > Number(l.product.quantity);
              return (
                <TableRow key={l.key}>
                  <TableCell>
                    <div className="text-sm font-medium">{l.product.name}</div>
                    {(l.product.pricing_mode === "auto" || l.product.cost_currency !== "TRY") && (
                      <div className="text-xs text-accent-foreground/80">
                        {l.product.pricing_mode === "auto" && side === "sale"
                          ? "Otomatik maliyet + hedef kâr · "
                          : ""}
                        {l.product.cost_currency} kuru:{" "}
                        {l.product.cost_currency === "TRY"
                          ? "1"
                          : (rates.data?.[l.product.cost_currency]?.rate.toLocaleString("tr-TR", {
                              minimumFractionDigits: 4,
                            }) ?? "kur yok")}{" "}
                        (belge fiyatı ve kur korunur)
                      </div>
                    )}
                    <div className="text-xs text-muted-foreground">
                      <span className="font-mono">{l.product.sku}</span> · Stok{" "}
                      {qty(l.product.quantity)} {l.product.unit}
                      {short && <span className="ml-1 text-destructive">· yetersiz stok</span>}
                    </div>
                  </TableCell>
                  <TableCell>
                    <Input
                      type="number"
                      min="0"
                      step="any"
                      aria-label="Miktar"
                      value={l.quantity}
                      onChange={update(l.key, "quantity")}
                    />
                  </TableCell>
                  <TableCell>
                    <Input
                      type="number"
                      min="0"
                      step="0.01"
                      aria-label="Birim fiyat"
                      value={l.unit_price}
                      onChange={update(l.key, "unit_price")}
                    />
                  </TableCell>
                  <TableCell>
                    <div className="grid min-w-64 grid-cols-4 gap-2">
                      {(["discount_rate", "discount_rate2", "discount_rate3", "discount_rate4"] as const).map((field, index) => (
                        <div key={field} className="space-y-1">
                          <Label htmlFor={`${l.key}-${field}`} className="text-xs text-muted-foreground">İsk. {index + 1}</Label>
                          <Input id={`${l.key}-${field}`} type="number" min="0" max="100" step="0.01" aria-label={`İskonto ${index + 1}`} value={l[field]} onChange={update(l.key, field)} />
                        </div>
                      ))}
                    </div>
                  </TableCell>
                  <TableCell>
                    <Input
                      type="number"
                      min="0"
                      max="100"
                      aria-label="KDV"
                      value={l.vat_rate}
                      onChange={update(l.key, "vat_rate")}
                    />
                  </TableCell>
                  <TableCell className="num text-right">{money(t.grand)}</TableCell>
                  <TableCell>
                    <Button
                      size="icon"
                      variant="ghost"
                      aria-label="Kalemi sil"
                      onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </TableCell>
                </TableRow>
              );
            })}
            {lines.length === 0 && (
              <TableRow>
                <TableCell colSpan={7} className="py-8 text-center text-sm text-muted-foreground">
                  <Plus className="mr-1 inline h-4 w-4" />
                  Yukarıdan ürün arayarak kalem ekleyin.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      <div className="grid gap-5 md:grid-cols-2">
        <div className="space-y-1.5">
          <Label className="text-xs">Açıklama</Label>
          <Textarea rows={4} value={description} onChange={(e) => setDescription(e.target.value)} />
        </div>
        <div className="space-y-2 rounded-xl border bg-card p-5 text-sm">
          <Row label="Ara toplam" value={money(totals.subtotal)} />
          <Row label="İskonto" value={`- ${money(totals.discount)}`} />
          <Row label="KDV" value={money(totals.vat)} />
          <div className="border-t pt-2">
            <Row label="Genel toplam" value={money(totals.grand)} strong />
          </div>
          <p className="pt-1 text-xs text-muted-foreground">
            {affectsStock
              ? "Kaydedildiğinde stok ve cari bakiyesi otomatik güncellenir."
              : "Bu belge stok ve cari bakiyesini etkilemez."}
          </p>
          <Button className="w-full" disabled={busy} onClick={save}>
            {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Kaydet ve onayla
          </Button>
        </div>
      </div>
    </div>
  );
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={`flex justify-between ${strong ? "text-base font-semibold" : ""}`}>
      <span className="text-muted-foreground">{label}</span>
      <span className="num">{value}</span>
    </div>
  );
}

function QuickProduct({ companyId, initialName, onClose, onCreated }: { companyId: string; initialName: string; onClose: () => void; onCreated: (p: Product) => void }) {
  const [f, setF] = useState({ name: initialName, sku: "", unit: "Adet", vat_rate: "20", purchase_price: "0", sale_price: "0" });
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });
  async function save(e: React.FormEvent) {
    e.preventDefault(); setBusy(true);
    const { data, error } = await supabase.from("products").insert({ company_id: companyId, name: f.name.trim(), sku: f.sku.trim(), unit: f.unit || "Adet", vat_rate: Number(f.vat_rate), purchase_price: Number(f.purchase_price), sale_price: Number(f.sale_price), currency: "TRY", cost_currency: "TRY" }).select("*").single();
    setBusy(false);
    if (error) { toast.error(errMsg(error)); return; }
    toast.success("Ürün kaydedildi ve faturaya eklendi");
    onCreated(data);
  }
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader><DialogTitle>Hızlı ürün kaydı</DialogTitle></DialogHeader>
        <form onSubmit={save} className="grid grid-cols-2 gap-3">
          <div className="col-span-2 space-y-1"><Label className="text-xs">Ürün adı *</Label><Input required value={f.name} onChange={set("name")} /></div>
          <div className="space-y-1"><Label className="text-xs">Stok kodu *</Label><Input required value={f.sku} onChange={set("sku")} /></div>
          <div className="space-y-1"><Label className="text-xs">Birim</Label><Input value={f.unit} onChange={set("unit")} /></div>
          <div className="space-y-1"><Label className="text-xs">Alış fiyatı (TL)</Label><Input type="number" min="0" step="0.01" value={f.purchase_price} onChange={set("purchase_price")} /></div>
          <div className="space-y-1"><Label className="text-xs">Satış fiyatı (TL)</Label><Input type="number" min="0" step="0.01" value={f.sale_price} onChange={set("sale_price")} /></div>
          <div className="space-y-1"><Label className="text-xs">KDV %</Label><Input type="number" min="0" max="100" value={f.vat_rate} onChange={set("vat_rate")} /></div>
          <div className="col-span-2 flex justify-end gap-2"><Button type="button" variant="ghost" onClick={onClose}>Vazgeç</Button><Button disabled={busy}>Kaydet ve ekle</Button></div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
