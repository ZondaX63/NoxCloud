import { useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Plus, Trash2, Upload, Lock, Package } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useCompanyId } from "@/lib/company";
import { errMsg, money } from "@/lib/format";
import { CURRENCIES, useLatestRates } from "@/lib/fx";
import { productPricing, parseCodes, type Product } from "@/lib/product-pricing";
import { useCatalog } from "./CatalogDialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";

type Supplier = {
  business_partner_id: string;
  supplier_code: string;
  last_purchase_price: number;
  currency: string;
};
type Cross = { kind: string; code: string };
const kinds = {
  manufacturer: "Üretici",
  equivalent: "Muadil",
  supplier: "Tedarikçi",
  original: "Orijinal",
};
export function ProductDialog({
  product,
  onClose,
}: {
  product: Product | null;
  onClose: () => void;
}) {
  const cid = useCompanyId(),
    qc = useQueryClient(),
    rates = useLatestRates(),
    catalog = useCatalog();
  const [f, setF] = useState({
    sku: product?.sku ?? "",
    name: product?.name ?? "",
    barcode: product?.barcode ?? "",
    brand: product?.brand ?? "",
    category: product?.category ?? "",
    description: product?.description ?? "",
    unit: product?.unit ?? "Adet",
    shelf_location: product?.shelf_location ?? "",
    critical_stock_level: product?.critical_stock_level ?? 0,
    vat_rate: product?.vat_rate ?? 20,
    purchase_price: product?.purchase_price ?? 0,
    sale_price: product?.sale_price ?? 0,
    currency: product?.currency ?? "TRY",
    cost_currency: product?.cost_currency ?? "TRY",
    pricing_mode: product?.pricing_mode ?? "manual",
    target_profit_percent: product?.target_profit_percent ?? 30,
    min_profit_percent: product?.min_profit_percent ?? 0,
    purchase_discount1: product?.purchase_discount1 ?? 0,
    purchase_discount2: product?.purchase_discount2 ?? 0,
    purchase_discount3: product?.purchase_discount3 ?? 0,
    purchase_discount4: product?.purchase_discount4 ?? 0,
    is_active: product?.is_active ?? true,
  });
  const [busy, setBusy] = useState(false),
    [tab, setTab] = useState("general"),
    [codes, setCodes] = useState(""),
    [cross, setCross] = useState<Cross[]>([]),
    [suppliers, setSuppliers] = useState<Supplier[]>([]),
    [files, setFiles] = useState<File[]>([]),
    [removedImages, setRemovedImages] = useState<string[]>([]);
  const related = useQuery({
    queryKey: ["product-related", product?.id],
    enabled: !!product,
    queryFn: async () => {
      if (!product) return null;
      const [o, c, s, i] = await Promise.all([
        supabase
          .from("product_oem_codes")
          .select("*")
          .eq("company_id", cid)
          .eq("product_id", product.id),
        supabase
          .from("product_cross_codes")
          .select("*")
          .eq("company_id", cid)
          .eq("product_id", product.id),
        supabase
          .from("product_suppliers")
          .select("*")
          .eq("company_id", cid)
          .eq("product_id", product.id),
        supabase
          .from("product_images")
          .select("*")
          .eq("company_id", cid)
          .eq("product_id", product.id),
      ]);
      for (const r of [o, c, s, i]) if (r.error) throw r.error;
      const images = await Promise.all(
        (i.data ?? []).map(async (x) => {
          const { data } = await supabase.storage
            .from("product-images")
            .createSignedUrl(x.storage_path, 3600);
          return { ...x, url: data?.signedUrl };
        }),
      );
      return { oem: o.data ?? [], cross: c.data ?? [], suppliers: s.data ?? [], images };
    },
  });
  const partners = useQuery({
    queryKey: ["supplier-options", cid],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("business_partners")
        .select("id,name")
        .eq("company_id", cid)
        .in("type", ["supplier", "both"])
        .eq("is_active", true)
        .order("name");
      if (error) throw error;
      return data;
    },
  });
  const [initialized, setInitialized] = useState(false);
  // Initialize editable relations once; subsequent refetches must not overwrite pending edits.
  if (related.data && !initialized) {
    setCodes(related.data.oem.map((x) => x.code).join(", "));
    setCross(related.data.cross.map((x) => ({ kind: x.kind, code: x.code })));
    setSuppliers(
      related.data.suppliers.map((x) => ({
        business_partner_id: x.business_partner_id,
        supplier_code: x.supplier_code ?? "",
        last_purchase_price: x.last_purchase_price,
        currency: x.currency,
      })),
    );
    setInitialized(true);
  }
  const pricing = productPricing({ ...product, ...f } as Product, rates.data);
  function text(k: keyof typeof f) {
    return (
      <Input id={k} value={String(f[k])} onChange={(e) => setF({ ...f, [k]: e.target.value })} />
    );
  }
  function number(k: keyof typeof f, max?: number) {
    return (
      <Input
        id={k}
        type="number"
        min="0"
        max={max}
        step="any"
        value={String(f[k])}
        onChange={(e) => setF({ ...f, [k]: e.target.value === "" ? "" : Number(e.target.value) })}
      />
    );
  }
  function choose(k: keyof typeof f, values: { value: string; label: string }[]) {
    return (
      <Select
        value={String(f[k]) || "__none"}
        onValueChange={(v) => setF({ ...f, [k]: v === "__none" ? "" : v })}
      >
        <SelectTrigger id={k}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {values.map((x) => (
            <SelectItem key={x.value} value={x.value}>
              {x.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    );
  }
  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (!f.name.trim()) {
      setTab("general");
      toast.error("Ürün adı gerekli");
      return;
    }
    if (pricing.sale === null) {
      toast.error("Fiyat için gerekli TCMB kuru bulunamadı");
      return;
    }
    if (pricing.markup !== null && pricing.markup < Number(f.min_profit_percent)) {
      const msg = pricing.markup < 0 ? "Satış fiyatı maliyetin altında (zararına satış). Yine de kaydedilsin mi?" : "Satış fiyatı minimum kâr oranının altında. Yine de kaydedilsin mi?";
      if (!window.confirm(msg)) return;
    }
    if (
      suppliers.some((x) => !x.business_partner_id) ||
      new Set(suppliers.map((x) => x.business_partner_id)).size !== suppliers.length
    ) {
      setTab("suppliers");
      toast.error("Her tedarikçiyi yalnızca bir kez seçin");
      return;
    }
    setBusy(true);
    try {
      const payload = {
        ...f,
        sku: f.sku.trim() || `NS-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
        name: f.name.trim(),
        barcode: f.barcode.trim() || null,
        brand: f.brand || null,
        category: f.category || null,
        description: f.description || null,
        unit: f.unit.trim() || "Adet",
        shelf_location: f.shelf_location || null,
      };
      let id = product?.id;
      if (id) {
        const { error } = await supabase
          .from("products")
          .update(payload)
          .eq("company_id", cid)
          .eq("id", id);
        if (error) throw error;
      } else {
        const { data, error } = await supabase
          .from("products")
          .insert({ ...payload, company_id: cid })
          .select("id")
          .single();
        if (error) throw error;
        id = data.id;
      }
      if (!id) throw Error("Ürün kaydedilemedi");
      const oem = parseCodes(codes);
      const existing = related.data?.oem ?? [];
      const removed = existing.filter((x) => !oem.includes(x.code)).map((x) => x.id);
      if (removed.length) {
        const { error } = await supabase.from("product_oem_codes").delete().in("id", removed);
        if (error) throw error;
      }
      const added = oem.filter((x) => !existing.some((y) => y.code === x));
      if (added.length) {
        const { error } = await supabase
          .from("product_oem_codes")
          .insert(added.map((code) => ({ company_id: cid, product_id: id, code })));
        if (error) throw error;
      }
      const oldCross = related.data?.cross ?? [],
        validCross = cross.filter((x) => x.code.trim());
      const removedCross = oldCross
        .filter((x) => !validCross.some((y) => y.kind === x.kind && y.code.trim() === x.code))
        .map((x) => x.id);
      if (removedCross.length) {
        const { error } = await supabase
          .from("product_cross_codes")
          .delete()
          .in("id", removedCross);
        if (error) throw error;
      }
      const newCross = validCross.filter(
        (x) => !oldCross.some((y) => y.kind === x.kind && y.code === x.code.trim()),
      );
      if (newCross.length) {
        const { error } = await supabase.from("product_cross_codes").upsert(
          newCross.map((x) => ({ ...x, code: x.code.trim(), company_id: cid, product_id: id })),
          { onConflict: "product_id,kind,code" },
        );
        if (error) throw error;
      }
      const oldSuppliers = related.data?.suppliers ?? [];
      const removeSuppliers = oldSuppliers
        .filter((x) => !suppliers.some((y) => y.business_partner_id === x.business_partner_id))
        .map((x) => x.id);
      if (removeSuppliers.length) {
        const { error } = await supabase
          .from("product_suppliers")
          .delete()
          .in("id", removeSuppliers);
        if (error) throw error;
      }
      if (suppliers.length) {
        const { error } = await supabase.from("product_suppliers").upsert(
          suppliers.map((x) => ({ ...x, company_id: cid, product_id: id })),
          { onConflict: "product_id,business_partner_id" },
        );
        if (error) throw error;
      }
      for (const file of files) {
        const path = `${cid}/${id}/${crypto.randomUUID()}.${file.name.split(".").pop()}`;
        const { error } = await supabase.storage.from("product-images").upload(path, file);
        if (error) throw error;
        const result = await supabase
          .from("product_images")
          .insert({ company_id: cid, product_id: id, storage_path: path, caption: file.name });
        if (result.error) {
          await supabase.storage.from("product-images").remove([path]);
          throw result.error;
        }
      }
      for (const imageId of removedImages) {
        const image = related.data?.images.find((x) => x.id === imageId);
        if (!image) continue;
        const { error } = await supabase.from("product_images").delete().eq("id", imageId);
        if (error) throw error;
        await supabase.storage.from("product-images").remove([image.storage_path]);
      }
      await qc.invalidateQueries();
      toast.success("Ürün kaydedildi");
      onClose();
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog
      open
      onOpenChange={(o) => {
        if (!o && !busy) onClose();
      }}
    >
      <DialogContent className="flex max-h-[92dvh] w-[calc(100%-1rem)] max-w-6xl flex-col overflow-hidden">
        <DialogHeader>
          <DialogTitle>{product ? "Ürünü düzenle" : "Yeni ürün kartı"}</DialogTitle>
        </DialogHeader>
        <form onSubmit={save} className="flex min-h-0 flex-1 flex-col">
          <div className="grid min-h-0 flex-1 gap-5 overflow-y-auto lg:grid-cols-[minmax(0,1fr)_300px]">
            <Tabs value={tab} onValueChange={setTab} className="min-w-0">
              <TabsList className="h-auto w-full flex-wrap justify-start">
                {[
                  ["general", "Genel Bilgiler"],
                  ["pricing", "Fiyatlandırma"],
                  ["stock", "Stok & Raf"],
                  ["codes", "OEM / Muadil"],
                  ["suppliers", "Tedarikçiler"],
                  ["images", "Görseller & Notlar"],
                ].map(([v, l]) => (
                  <TabsTrigger key={v} value={v ?? "general"}>
                    {l}
                  </TabsTrigger>
                ))}
              </TabsList>
              <TabsContent value="general" className="space-y-4 py-3">
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Ürün adı *" id="name">
                    {text("name")}
                  </Field>
                  <Field label="Stok kodu (boşsa otomatik)" id="sku">
                    <div className="flex gap-2">
                      {text("sku")}
                      <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        aria-label="Stok kodu oluştur"
                        onClick={() =>
                          setF({ ...f, sku: `NS-${crypto.randomUUID().slice(0, 8).toUpperCase()}` })
                        }
                      >
                        <Plus className="size-4" />
                      </Button>
                    </div>
                  </Field>
                  <Field label="Barkod" id="barcode">
                    {text("barcode")}
                  </Field>
                  <Field label="Marka" id="brand">
                    {choose("brand", [
                      { value: "__none", label: "Marka seçin" },
                      ...Array.from(
                        new Set([
                          f.brand,
                          ...(catalog.data ?? [])
                            .filter((x) => x.kind === "brand")
                            .map((x) => x.name),
                        ]),
                      )
                        .filter(Boolean)
                        .map((x) => ({ value: x, label: x })),
                    ])}
                  </Field>
                  <Field label="Kategori" id="category">
                    {choose("category", [
                      { value: "__none", label: "Kategori seçin" },
                      ...Array.from(
                        new Set([
                          f.category,
                          ...(catalog.data ?? [])
                            .filter((x) => x.kind === "category")
                            .map((x) => x.name),
                        ]),
                      )
                        .filter(Boolean)
                        .map((x) => ({ value: x, label: x })),
                    ])}
                  </Field>
                  <div className="flex items-center gap-2 pt-5">
                    <Checkbox
                      id="active"
                      checked={f.is_active}
                      onCheckedChange={(v) => setF({ ...f, is_active: v === true })}
                    />
                    <Label htmlFor="active">Aktif ürün</Label>
                  </div>
                </div>
              </TabsContent>
              <TabsContent value="pricing" className="space-y-5 py-3">
                <h3 className="font-medium">Referans maliyet</h3>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Alış liste fiyatı" id="purchase_price">
                    {number("purchase_price")}
                  </Field>
                  <Field label="Maliyet para birimi" id="cost_currency">
                    {choose(
                      "cost_currency",
                      CURRENCIES.map((x) => ({ value: x, label: x })),
                    )}
                  </Field>
                </div>
                <div className="text-sm text-muted-foreground">
                  TCMB Döviz Satış:{" "}
                  <span className="num">
                    {f.cost_currency === "TRY"
                      ? "1"
                      : (rates.data?.[f.cost_currency]?.rate ?? "Kur bulunamadı")}
                  </span>
                </div>
                <h3 className="font-medium">Kademeli alış iskontoları</h3>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {(
                    [
                      "purchase_discount1",
                      "purchase_discount2",
                      "purchase_discount3",
                      "purchase_discount4",
                    ] as const
                  ).map((k, i) => (
                    <Field key={k} label={`İsk. ${i + 1} %`} id={k}>
                      {number(k, 100)}
                    </Field>
                  ))}
                </div>
                <div className="border-t pt-4">
                  <h3 className="mb-3 font-medium">Satış fiyatı</h3>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label="Fiyatlandırma yöntemi" id="pricing_mode">
                      {choose("pricing_mode", [
                        { value: "manual", label: "Manuel kart fiyatı" },
                        { value: "auto", label: "Otomatik · Maliyet × hedef kâr" },
                      ])}
                    </Field>
                    <Field label="Hedef kâr oranı %" id="target_profit_percent">
                      {number("target_profit_percent")}
                    </Field>
                    {f.pricing_mode === "manual" && (
                      <>
                        <Field label="Manuel satış fiyatı (KDV hariç)" id="sale_price">
                          {number("sale_price")}
                        </Field>
                        <Field label="Satış para birimi" id="currency">
                          {choose(
                            "currency",
                            CURRENCIES.map((x) => ({ value: x, label: x })),
                          )}
                        </Field>
                      </>
                    )}
                    <Field label="Minimum kâr uyarısı %" id="min_profit_percent">
                      {number("min_profit_percent")}
                    </Field>
                    <Field label="KDV oranı" id="vat_rate">
                      {choose(
                        "vat_rate",
                        ["0", "1", "10", "20"].map((x) => ({ value: x, label: `%${x}` })),
                      )}
                    </Field>
                  </div>
                </div>
              </TabsContent>
              <TabsContent value="stock" className="space-y-4 py-3">
                <div className="flex items-center gap-3 border-b pb-4">
                  <Package className="size-5 text-muted-foreground" />
                  <span>
                    Mevcut stok:{" "}
                    <strong className="num">
                      {product?.quantity ?? 0} {f.unit}
                    </strong>
                  </span>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Birim" id="unit">
                    {text("unit")}
                  </Field>
                  <Field label="Raf yeri" id="shelf_location">
                    {text("shelf_location")}
                  </Field>
                  <Field label="Kritik stok seviyesi" id="critical_stock_level">
                    {number("critical_stock_level")}
                  </Field>
                </div>
              </TabsContent>
              <TabsContent value="codes" className="space-y-4 py-3">
                <Field label="OEM kodları" id="oem">
                  <Textarea
                    id="oem"
                    placeholder="34116775277, 34 11 6 775 277"
                    value={codes}
                    onChange={(e) => setCodes(e.target.value)}
                  />
                </Field>
                <h3 className="font-medium">Çapraz referanslar</h3>
                {cross.map((x, i) => (
                  <div key={i} className="flex gap-2">
                    <Select
                      value={x.kind}
                      onValueChange={(v) =>
                        setCross(cross.map((y, j) => (j === i ? { ...y, kind: v } : y)))
                      }
                    >
                      <SelectTrigger className="w-32">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {Object.entries(kinds).map(([v, l]) => (
                          <SelectItem key={v} value={v}>
                            {l}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Input
                      aria-label="Çapraz kod"
                      value={x.code}
                      onChange={(e) =>
                        setCross(
                          cross.map((y, j) => (j === i ? { ...y, code: e.target.value } : y)),
                        )
                      }
                    />
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      aria-label="Çapraz kodu sil"
                      onClick={() => setCross(cross.filter((_, j) => j !== i))}
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </div>
                ))}
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setCross([...cross, { kind: "equivalent", code: "" }])}
                >
                  <Plus className="size-4" />
                  Kod ekle
                </Button>
              </TabsContent>
              <TabsContent value="suppliers" className="space-y-4 py-3">
                {suppliers.map((s, i) => (
                  <div key={i} className="space-y-3 border-b pb-4">
                    <div className="flex gap-2">
                      <Select
                        value={s.business_partner_id}
                        onValueChange={(v) =>
                          setSuppliers(
                            suppliers.map((x, j) =>
                              i === j ? { ...x, business_partner_id: v } : x,
                            ),
                          )
                        }
                      >
                        <SelectTrigger>
                          <SelectValue placeholder="Tedarikçi seçin" />
                        </SelectTrigger>
                        <SelectContent>
                          {partners.data?.map((p) => (
                            <SelectItem key={p.id} value={p.id}>
                              {p.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        aria-label="Tedarikçiyi çıkar"
                        onClick={() => setSuppliers(suppliers.filter((_, j) => j !== i))}
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-3">
                      <Field label="Tedarikçi parça kodu">
                        <Input
                          value={s.supplier_code}
                          onChange={(e) =>
                            setSuppliers(
                              suppliers.map((x, j) =>
                                i === j ? { ...x, supplier_code: e.target.value } : x,
                              ),
                            )
                          }
                        />
                      </Field>
                      <Field label="Son alış fiyatı">
                        <Input
                          type="number"
                          min="0"
                          step="any"
                          value={s.last_purchase_price}
                          onChange={(e) =>
                            setSuppliers(
                              suppliers.map((x, j) =>
                                i === j ? { ...x, last_purchase_price: Number(e.target.value) } : x,
                              ),
                            )
                          }
                        />
                      </Field>
                      <Field label="Para birimi">
                        <Select
                          value={s.currency}
                          onValueChange={(v) =>
                            setSuppliers(
                              suppliers.map((x, j) => (i === j ? { ...x, currency: v } : x)),
                            )
                          }
                        >
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {CURRENCIES.map((c) => (
                              <SelectItem key={c} value={c}>
                                {c}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </Field>
                    </div>
                  </div>
                ))}
                <Button
                  type="button"
                  variant="outline"
                  onClick={() =>
                    setSuppliers([
                      ...suppliers,
                      {
                        business_partner_id: "",
                        supplier_code: "",
                        last_purchase_price: 0,
                        currency: f.cost_currency,
                      },
                    ])
                  }
                >
                  <Plus className="size-4" />
                  Tedarikçi ekle
                </Button>
              </TabsContent>
              <TabsContent value="images" className="space-y-4 py-3">
                <Field label="Açıklama / Notlar" id="description">
                  <Textarea
                    id="description"
                    rows={4}
                    value={f.description}
                    onChange={(e) => setF({ ...f, description: e.target.value })}
                  />
                </Field>
                <div className="grid grid-cols-2 gap-3">
                  {related.data?.images
                    .filter((x) => !removedImages.includes(x.id))
                    .map((x) => (
                      <div key={x.id} className="relative">
                        <img
                          src={x.url}
                          alt={x.caption ?? f.name}
                          className="aspect-square w-full rounded-md border object-contain"
                        />
                        <Button
                          type="button"
                          size="icon"
                          variant="secondary"
                          className="absolute right-2 top-2"
                          aria-label="Görseli kaldır"
                          onClick={() => setRemovedImages([...removedImages, x.id])}
                        >
                          <Trash2 className="size-4" />
                        </Button>
                      </div>
                    ))}
                </div>
                <Label htmlFor="images" className="flex cursor-pointer items-center gap-2">
                  <Upload className="size-4" />
                  Ürün görselleri · JPG, PNG, WEBP · en fazla 5 MB
                </Label>
                <Input
                  id="images"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  onChange={(e) => {
                    const selected = Array.from(e.target.files ?? []);
                    if (
                      selected.some(
                        (x) =>
                          x.size > 5 * 1024 * 1024 ||
                          !["image/jpeg", "image/png", "image/webp"].includes(x.type),
                      )
                    ) {
                      toast.error("JPG, PNG veya WEBP görseli seçin; en fazla 5 MB");
                      return;
                    }
                    setFiles(selected);
                  }}
                />
                {files.map((x) => (
                  <div key={x.name} className="text-sm">
                    {x.name}
                  </div>
                ))}
              </TabsContent>
            </Tabs>
            <aside className="space-y-3 border-t pt-4 lg:border-l lg:border-t-0 lg:pl-5">
              <div className="text-xs font-semibold uppercase text-accent-foreground">
                Canlı finansal özet
              </div>
              <div className="border-b pb-4">
                <div className="text-xs text-muted-foreground">Güncel referans maliyet</div>
                <div className="num mt-1 text-2xl font-semibold">
                  {pricing.cost === null ? "Kur yok" : money(pricing.cost)}
                </div>
              </div>
              {[
                ["Önerilen satış", pricing.suggested],
                ["Aktif satış (KDV hariç)", pricing.sale],
                ["Müşteri bitiş fiyatı", pricing.final],
                ["Tahmini birim kâr", pricing.profit],
              ].map(([l, v]) => (
                <div
                  key={String(l)}
                  className="flex flex-wrap justify-between gap-2 border-b py-2 text-sm"
                >
                  <span>{l}</span>
                  <strong className="num">{v === null ? "—" : money(Number(v))}</strong>
                </div>
              ))}
              <div className="flex justify-between text-sm">
                <span>Kâr / maliyet</span>
                <span className="num">
                  {pricing.markup === null ? "—" : `%${pricing.markup.toFixed(2)}`}
                </span>
              </div>
              <div className="flex justify-between text-sm">
                <span>Kâr marjı / satış</span>
                <span className="num">
                  {pricing.margin === null ? "—" : `%${pricing.margin.toFixed(2)}`}
                </span>
              </div>
              {pricing.markup !== null && pricing.markup < Number(f.min_profit_percent) && (
                <p role="alert" className="text-sm text-destructive">
                  Minimum kâr oranının altında
                </p>
              )}
              <div className="flex gap-2 pt-4 text-xs text-muted-foreground">
                <Lock className="size-4 shrink-0" />
                <span>
                  Belgeye kaydedilen fiyat ve kur korunur; sonraki değişiklikler eski belgeyi
                  etkilemez.
                </span>
              </div>
            </aside>
          </div>
          {related.error && (
            <p role="alert" className="text-destructive">
              {errMsg(related.error)}
            </p>
          )}
          <DialogFooter className="mt-4 border-t pt-4">
            <Button type="button" variant="ghost" disabled={busy} onClick={onClose}>
              Vazgeç
            </Button>
            <Button type="submit" disabled={busy || related.isLoading || !!related.error}>
              {busy ? "Kaydediliyor…" : "Kaydet"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
function Field({ label, id, children }: { label: string; id?: string; children: ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id} className="text-xs">
        {label}
      </Label>
      {children}
    </div>
  );
}
