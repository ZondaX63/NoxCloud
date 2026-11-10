import { useEffect, useRef, useState } from "react";
import { Partner360Button } from "@/components/partners/Partner360Drawer";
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
import { Trash2, UserPlus, ScanBarcode, Keyboard, PauseCircle, PlayCircle } from "lucide-react";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";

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
  const [mode, setMode] = useState("cash");
  const [discount, setDiscount] = useState("0");
  const [note, setNote] = useState("");
  const [quick, setQuick] = useState(false);
  const [customerName, setCustomerName] = useState("");
  const [phone, setPhone] = useState("");
  const [help, setHelp] = useState(false);
  const [held, setHeld] = useState<{ id: string; at: string; partner: string; cart: any[]; discount: string; note: string }[]>([]);
  const searchRef = useRef<HTMLInputElement>(null);
  const holdKey = `noxstock.pos.held.${cid}`;
  useEffect(() => { try { setHeld(JSON.parse(localStorage.getItem(holdKey) || "[]")); } catch { setHeld([]); } }, [holdKey]);
  function saveHeld(h: typeof held) { setHeld(h); localStorage.setItem(holdKey, JSON.stringify(h)); }
  const defaultPartner = f.data?.partners.find((p: any) => /perakende/i.test(p.name))?.id ?? "";
  useEffect(() => { if (!partner && defaultPartner) setPartner(defaultPartner); }, [defaultPartner, partner]);
  function resetSale() { setCart([]); setDiscount("0"); setNote(""); setPartner(defaultPartner); setKey(newOperationKey()); }
  function holdCart() {
    if (!cart.length) return;
    saveHeld([{ id: crypto.randomUUID(), at: new Date().toISOString(), partner, cart, discount, note }, ...held]);
    resetSale(); toast.success("Sepet bekletmeye alındı");
  }
  function resumeHeld(id: string) {
    const h = held.find((x) => x.id === id); if (!h) return;
    if (cart.length && !confirm("Mevcut sepet bekletmeye alınsın ve seçilen sepet açılsın mı?")) return;
    const rest = held.filter((x) => x.id !== id);
    saveHeld(cart.length ? [{ id: crypto.randomUUID(), at: new Date().toISOString(), partner, cart, discount, note }, ...rest] : rest);
    setCart(h.cart); setPartner(h.partner); setDiscount(h.discount); setNote(h.note); setKey(newOperationKey());
  }
  const partnerName = (id: string) => f.data?.partners.find((p: any) => p.id === id)?.name ?? "Cari seçilmedi";
  async function quickCustomer(e: React.FormEvent) { e.preventDefault(); setBusy(true); const { data, error } = await supabase.from("business_partners").insert({ company_id: cid, name: customerName.trim(), phone: phone || null, type: "customer" }).select("id").single(); setBusy(false); if(error) { toast.error(errMsg(error)); return; } setPartner(data.id); setQuick(false); setCustomerName(""); setPhone(""); await qc.invalidateQueries(); }
  const recent = useQuery({ queryKey: ["pos-recent",cid], queryFn: async () => { const {data,error}=await supabase.from("documents").select("id,doc_number,grand_total,status").eq("company_id",cid).eq("type","pos_sale").order("created_at",{ascending:false}).limit(5); if(error) throw error; return data; } });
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
  const cartIdsKey = cart.map((x) => x.product_id).sort().join(",");
  const oems = useQuery({
    queryKey: ["pos-oem", cid, cartIdsKey],
    enabled: cart.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("product_oem_codes")
        .select("product_id, code")
        .in("product_id", cartIdsKey.split(","));
      if (error) throw error;
      const m = new Map<string, string[]>();
      for (const r of data) m.set(r.product_id, [...(m.get(r.product_id) ?? []), r.code]);
      return m;
    },
  });
  const totals = calcTotals(
    cart.map((x) => ({
      quantity: x.quantity,
      unit_price: Number(x.unit_price) || 0,
      discount_rate: Number(discount),
      vat_rate: Number(x.vat_rate),
    })),
  );
  function add(p: any) {
    const pr = productPricing(p, rates.data);
    const unit = pr.sale;
    if (unit == null) {
      toast.error("Bu ürün için güncel kur yok");
      return;
    }
    const list = Math.round(unit * 100) / 100;
    const cost = (pr as any).cost;
    setCart((c) =>
      c.some((x) => x.product_id === p.id)
        ? c.map((x) => (x.product_id === p.id ? { ...x, quantity: x.quantity + 1 } : x))
        : [
            ...c,
            {
              product_id: p.id,
              name: p.name,
              sku: p.sku,
              quantity: 1,
              unit_price: list,
              list_price: list,
              cost: typeof cost === "number" ? Math.round(cost * 100) / 100 : null,
              vat_rate: p.vat_rate,
            },
          ],
    );
    setKey(newOperationKey());
  }
  async function checkout() {
    setBusy(true);
    try {
      const { data, error } = await supabase.rpc("pos_sale_post", {
        _company_id: cid,
        _partner_id: partner,
        _account_id: (mode === "credit" ? null : account) as unknown as string,
        _description: note,
        _items: cart.map(({ name, sku, list_price, cost, ...x }) => ({ ...x, unit_price: Math.round(Number(x.unit_price) * 100) / 100, discount_rate: Number(discount) })),
        _operation_key: key,
      });
      if (error) throw error;
      toast.success("Satış tamamlandı");
      resetSale();
      await qc.invalidateQueries();
      nav({ to: "/faturalar/$id", params: { id: data } });
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  }
  const walkIn = !!partner && partner === defaultPartner;
  const canCheckout = !(busy || !cart.length || !partner || (mode === "credit" && walkIn) || (mode !== "credit" && !account) || !(Number(discount) >= 0 && Number(discount) <= 100) || cart.some((x) => !(x.quantity > 0) || x.unit_price === "" || !(Number(x.unit_price) >= 0)));
  const keyRef = useRef<(e: KeyboardEvent) => void>(() => {});
  keyRef.current = (e: KeyboardEvent) => {
    const k = e.key;
    if (k === "F1") { e.preventDefault(); setHelp(true); }
    else if (k === "F2") { e.preventDefault(); searchRef.current?.focus(); searchRef.current?.select(); }
    else if (k === "F4") { e.preventDefault(); setMode("cash"); setAccount(""); }
    else if (k === "F6") { e.preventDefault(); setMode("bank"); setAccount(""); }
    else if (k === "F7") { e.preventDefault(); if (walkIn) { toast.error("Perakende (ayaklı) müşteriye veresiye satılamaz; kayıtlı bir cari seçin"); return; } setMode("credit"); setAccount(""); }
    else if (k === "F8") { e.preventDefault(); holdCart(); }
    else if (k === "F9" || (k === "Enter" && (e.ctrlKey || e.metaKey))) { e.preventDefault(); if (canCheckout) checkout(); else toast.error("Satış için sepet, cari ve tahsilat hesabı gerekli"); }
    else if (k === "Delete" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); if (cart.length && confirm("Sepet temizlensin mi?")) resetSale(); }
  };
  useEffect(() => { const h = (e: KeyboardEvent) => keyRef.current(e); window.addEventListener("keydown", h); return () => window.removeEventListener("keydown", h); }, []);
  useEffect(() => { searchRef.current?.focus(); }, []);
  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
      <div className="space-y-3">
        <div className="flex items-center gap-2"><ScanBarcode className="size-5 shrink-0 text-muted-foreground" /><Input
          ref={searchRef}
          onKeyUp={(e) => { if (e.key === "Escape") setSearch(""); }}
          aria-label="Ürün ara"
          placeholder="Ad, SKU, barkod veya OEM"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          onKeyDown={e => { if(e.key === "Enter") { const exact = products.data?.find(p => p.barcode === search.trim() || p.sku === search.trim()); if(exact) { add(exact); setSearch(""); } else if(products.data?.length === 1 && products.data[0]) {add(products.data[0]);setSearch("");} else toast.error("Barkod bulunamadı veya birden fazla sonuç var"); } }}
        /><Button variant="outline" onClick={() => setHelp(true)} title="Klavye kısayolları (F1)"><Keyboard className="mr-1 size-4" />Kısayollar</Button></div>
        <Dialog open={help} onOpenChange={setHelp}><DialogContent><DialogHeader><DialogTitle>Klavye kısayolları</DialogTitle></DialogHeader>
          <div className="divide-y text-sm">
            {[["F1","Bu kılavuzu aç"],["F2","Ürün arama / barkod kutusuna git"],["Enter","Barkod veya tek sonucu sepete ekle"],["Esc","Arama kutusunu temizle"],["F4","Ödeme: Nakit"],["F6","Ödeme: Banka / Kart"],["F7","Ödeme: Cari (veresiye)"],["F8","Sepeti beklet"],["F9 / Ctrl+Enter","Satışı tamamla"],["Ctrl+Delete","Sepeti temizle"]].map(([k, d]) => (
              <div key={k} className="flex items-center justify-between py-2"><span>{d}</span><kbd className="rounded border bg-muted px-2 py-0.5 font-mono text-xs">{k}</kbd></div>
            ))}
          </div>
        </DialogContent></Dialog>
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
        <section className="pt-4"><h2 className="mb-2 font-medium">Son satışlar</h2>{recent.data?.map(d => <Button key={d.id} variant="ghost" className="flex h-auto w-full justify-between border-b py-3" onClick={() => nav({to:"/faturalar/$id",params:{id:d.id}})}><span>{d.doc_number}</span><span className="num">{money(d.grand_total)}</span></Button>)}</section>
      </div>
      <aside className="space-y-4 rounded-xl border bg-card p-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-medium">Sepet {cart.length > 0 && <span className="text-muted-foreground">({cart.length})</span>}</h2>
          <div className="flex gap-1">
            <Button size="sm" variant="outline" disabled={!cart.length} onClick={holdCart} title="Sepeti beklet (F8)"><PauseCircle className="mr-1 size-4" />Beklet</Button>
            <Button size="sm" variant="ghost" disabled={!cart.length} onClick={() => { if (confirm("Sepet temizlensin mi?")) resetSale(); }} title="Sepeti temizle (Ctrl+Delete)"><Trash2 className="size-4" /></Button>
          </div>
        </div>
        {held.length > 0 && (
          <div className="space-y-2 rounded-lg border border-dashed bg-muted/40 p-3">
            <div className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Bekleyen sepetler ({held.length})</div>
            {held.map((h) => {
              const t = calcTotals(h.cart.map((x) => ({ quantity: x.quantity, unit_price: Number(x.unit_price) || 0, discount_rate: Number(h.discount), vat_rate: Number(x.vat_rate) })));
              return (
                <div key={h.id} className="flex items-center gap-2 rounded-md border bg-card p-2">
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium">{partnerName(h.partner)}</div>
                    <div className="text-xs text-muted-foreground">{new Date(h.at).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" })} · {h.cart.length} kalem · <span className="num">{money(t.grand)}</span></div>
                  </div>
                  <Button size="icon" variant="ghost" title="Sepeti aç" onClick={() => resumeHeld(h.id)}><PlayCircle className="size-4" /></Button>
                  <Button size="icon" variant="ghost" title="Bekleyen sepeti sil" onClick={() => { if (confirm("Bekleyen sepet silinsin mi?")) saveHeld(held.filter((x) => x.id !== h.id)); }}><Trash2 className="size-4 text-destructive" /></Button>
                </div>
              );
            })}
          </div>
        )}
        {!cart.length && <p className="text-sm text-muted-foreground">Sepet boş.</p>}
        {cart.map((x) => (
          <div key={x.product_id} className="space-y-1.5 rounded-md border p-2">
          <div className="flex items-start gap-2">
            <div className="min-w-0 flex-1">
              <div className="break-words text-sm font-medium leading-snug">{x.name}</div>
              {x.sku && <div className="num truncate text-xs text-muted-foreground">Stok kodu: {x.sku}</div>}
            </div>
            <Button
              variant="ghost"
              size="icon"
              className="-mr-1 -mt-1 shrink-0"
              title="Sepetten çıkar"
              onClick={() => {
                setCart((c) => c.filter((y) => y.product_id !== x.product_id));
                setKey(newOperationKey());
              }}
            >
              <Trash2 />
            </Button>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div className="space-y-0.5">
              <span className="text-[11px] text-muted-foreground">Fiyat</span>
              <Input
                aria-label={`${x.name} birim fiyat`}
                title="Birim fiyat (KDV hariç)"
                type="number"
                min="0"
                step="0.01"
                value={x.unit_price}
                onChange={(e) => {
                  setCart((c) =>
                    c.map((y) =>
                      y.product_id === x.product_id ? { ...y, unit_price: e.target.value === "" ? "" : Number(e.target.value) } : y,
                    ),
                  );
                  setKey(newOperationKey());
                }}
              />
            </div>
            <div className="space-y-0.5">
              <span className="text-[11px] text-muted-foreground">Adet</span>
              <Input
                aria-label={`${x.name} adet`}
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
            </div>
            <div className="space-y-0.5">
              <span className="text-[11px] text-muted-foreground">KDV</span>
              <select
                aria-label={`${x.name} KDV`}
                title="KDV oranı"
                className="h-9 w-full rounded-md border border-input bg-background px-1 text-sm"
                value={String(Number(x.vat_rate))}
                onChange={(e) => {
                  setCart((c) =>
                    c.map((y) =>
                      y.product_id === x.product_id ? { ...y, vat_rate: Number(e.target.value) } : y,
                    ),
                  );
                  setKey(newOperationKey());
                }}
              >
                {Array.from(new Set([0, 1, 10, 20, Number(x.vat_rate)])).sort((a, b) => a - b).map((r) => (
                  <option key={r} value={String(r)}>%{r}</option>
                ))}
              </select>
            </div>
          </div>
          {(x.list_price != null && Number(x.unit_price) !== x.list_price) || (x.cost != null && Number(x.unit_price) < x.cost) ? (
            <div className="flex flex-wrap items-center gap-2 pl-1 text-xs">
              {x.cost != null && Number(x.unit_price) < x.cost && (
                <span className="text-destructive">Maliyet altı satış — maliyet {money(x.cost)}</span>
              )}
              {x.list_price != null && Number(x.unit_price) !== x.list_price && (
                <button type="button" className="text-muted-foreground underline" onClick={() => { setCart((c) => c.map((y) => y.product_id === x.product_id ? { ...y, unit_price: x.list_price } : y)); setKey(newOperationKey()); }}>
                  Liste fiyatına dön ({money(x.list_price)})
                </button>
              )}
            </div>
          ) : null}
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
        <div className="flex gap-2"><Button variant="outline" className="flex-1" onClick={() => setQuick(true)}><UserPlus className="mr-2 size-4" />Hızlı müşteri</Button>{partner && <Partner360Button id={partner} label="Müşteri 360°" />}</div>
        <Tabs value={mode} onValueChange={v => {setMode(v);setAccount("");}}><TabsList className="w-full"><TabsTrigger value="cash">Nakit</TabsTrigger><TabsTrigger value="bank">Banka / Kart</TabsTrigger><TabsTrigger value="credit" disabled={walkIn}>Cari</TabsTrigger></TabsList></Tabs>
        {walkIn && mode === "credit" && <p className="text-xs text-destructive">Perakende (ayaklı) müşteriye veresiye satılamaz; Nakit/Kart seçin veya kayıtlı cari seçin.</p>}
        {mode !== "credit" && <>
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
            {f.data?.accounts.filter(a => mode === "cash" ? a.type === "cash" : a.type !== "cash").map((a) => (
              <SelectItem key={a.id} value={a.id}>
                {a.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        </>}
        <Label>İskonto (%)</Label><Input aria-label="Sepet iskontosu" type="number" min="0" max="100" step="0.01" value={discount} onChange={e => setDiscount(e.target.value)} />
        <Textarea aria-label="Satış notu" placeholder="Satış notu" value={note} onChange={e => setNote(e.target.value)} />
        <div className="flex justify-between text-lg font-semibold">
          <span>Toplam</span>
          <span className="num">{money(totals.grand)}</span>
        </div>
        <Button
          className="w-full"
          disabled={!canCheckout}
          onClick={checkout}
        >
          Satışı tamamla
        </Button>
      </aside>
      <Dialog open={quick} onOpenChange={setQuick}><DialogContent><DialogHeader><DialogTitle>Hızlı müşteri</DialogTitle></DialogHeader><form onSubmit={quickCustomer} className="space-y-3"><Label>Ünvan</Label><Input aria-label="Müşteri ünvanı" required value={customerName} onChange={e => setCustomerName(e.target.value)}/><Label>Telefon</Label><Input value={phone} onChange={e => setPhone(e.target.value)}/><Button disabled={busy || !customerName.trim()}>Müşteriyi kaydet</Button></form></DialogContent></Dialog>
    </div>
  );
}
