import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Download, Upload } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useCompanyId } from "@/lib/company";
import { errMsg } from "@/lib/format";
import { type Product } from "@/lib/product-pricing";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { CURRENCIES } from "@/lib/fx";
const columns = [
  ["sku", "SKU"],
  ["name", "Ürün adı"],
  ["barcode", "Barkod"],
  ["brand", "Marka"],
  ["category", "Kategori"],
  ["unit", "Birim"],
  ["purchase_price", "Alış fiyatı"],
  ["cost_currency", "Maliyet para birimi"],
  ["sale_price", "Satış fiyatı"],
  ["currency", "Satış para birimi"],
  ["pricing_mode", "Fiyat modu"],
  ["target_profit_percent", "Hedef kâr %"],
  ["vat_rate", "KDV %"],
  ["critical_stock_level", "Kritik stok"],
  ["shelf_location", "Raf"],
  ["purchase_discount1", "İskonto 1"],
  ["purchase_discount2", "İskonto 2"],
  ["purchase_discount3", "İskonto 3"],
  ["purchase_discount4", "İskonto 4"],
  ["description", "Açıklama"],
  ["is_active", "Aktif"],
  ["min_profit_percent", "Minimum kâr %"],
] as const;
type Row = Omit<Product, "id" | "company_id" | "quantity" | "created_at" | "updated_at">;
export function ProductExcel({ products }: { products: Product[] }) {
  const input = useRef<HTMLInputElement>(null),
    cid = useCompanyId(),
    qc = useQueryClient();
  const [headersPresent, setHeadersPresent] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false),
    [rows, setRows] = useState<Row[] | null>(null),
    [errors, setErrors] = useState<string[]>([]),
    [done, setDone] = useState(0);
  async function exportFile() {
    setBusy(true);
    try {
      const { default: ExcelJS } = await import("exceljs");
      const book = new ExcelJS.Workbook(),
        sheet = book.addWorksheet("Ürünler");
      sheet.columns = columns.map(([key, header]) => ({ key, header, width: 22 }));
      products.forEach((p) => sheet.addRow(p));
      sheet.views = [{ state: "frozen", ySplit: 1 }];
      const data = await book.xlsx.writeBuffer();
      const blob = new Blob([new Uint8Array(data)], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });
      const url = URL.createObjectURL(blob),
        a = document.createElement("a");
      a.href = url;
      a.download = "NoxStock-urunler.xlsx";
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  }
  async function read(file: File) {
    setBusy(true);
    setDone(0);
    setRows(null);
    setErrors([]);
    try {
      if (file.size > 10 * 1024 * 1024) throw Error("Dosya en fazla 10 MB olabilir");
      const { default: ExcelJS } = await import("exceljs");
      const book = new ExcelJS.Workbook();
      await book.xlsx.load(await file.arrayBuffer());
      const sheet = book.worksheets[0];
      if (!sheet) throw Error("Excel sayfası yok");
      if (sheet.rowCount > 5001) throw Error("Bir aktarımda en fazla 5000 ürün");
      const headers = new Map<string, number>();
      sheet.getRow(1).eachCell((cell, i) => headers.set(cell.text.trim(), i));
      setHeadersPresent(new Set(headers.keys()));
      if (!headers.has("SKU") || !headers.has("Ürün adı"))
        throw Error("SKU ve Ürün adı sütunları gerekli");
      const result: Row[] = [],
        issues: string[] = [],
        seen = new Set<string>();
      sheet.eachRow((row, index) => {
        if (index === 1) return;
        const read = (header: string) => {
          const col = headers.get(header);
          return col ? row.getCell(col).text.trim() : "";
        };
        if (!columns.some(([, h]) => read(h))) return;
        const raw = Object.fromEntries(columns.map(([k, h]) => [k, read(h)]));
        const n = (k: string, def = 0) => (raw[k] ? Number(raw[k].replace(",", ".")) : def);
        const item = {
          sku: raw["sku"] ?? "",
          name: raw["name"] ?? "",
          barcode: (raw["barcode"] ?? "") || null,
          brand: (raw["brand"] ?? "") || null,
          category: (raw["category"] ?? "") || null,
          unit: (raw["unit"] ?? "") || "Adet",
          purchase_price: n("purchase_price"),
          cost_currency: (raw["cost_currency"] ?? "") || "TRY",
          sale_price: n("sale_price"),
          currency: (raw["currency"] ?? "") || "TRY",
          pricing_mode: (raw["pricing_mode"] ?? "") || "manual",
          target_profit_percent: n("target_profit_percent", 30),
          vat_rate: n("vat_rate", 20),
          critical_stock_level: n("critical_stock_level"),
          shelf_location: (raw["shelf_location"] ?? "") || null,
          purchase_discount1: n("purchase_discount1"),
          purchase_discount2: n("purchase_discount2"),
          purchase_discount3: n("purchase_discount3"),
          purchase_discount4: n("purchase_discount4"),
          description: raw["description"] || null,
          is_active: !["false", "0", "hayır"].includes((raw["is_active"] || "true").toLowerCase()),
          min_profit_percent: n("min_profit_percent"),
        };
        const numbers = [
          item.purchase_price,
          item.sale_price,
          item.target_profit_percent,
          item.critical_stock_level,
        ];
        if (!item.sku || !item.name) issues.push(`Satır ${index}: SKU ve ürün adı gerekli`);
        if (seen.has(item.sku)) issues.push(`Satır ${index}: Tekrarlanan SKU ${item.sku}`);
        seen.add(item.sku);
        if (numbers.some((x) => !Number.isFinite(x) || x < 0))
          issues.push(`Satır ${index}: Geçersiz fiyat veya miktar`);
        if (
          !["manual", "auto"].includes(item.pricing_mode) ||
          !CURRENCIES.includes(item.currency) ||
          !CURRENCIES.includes(item.cost_currency)
        )
          issues.push(`Satır ${index}: Fiyat modu veya para birimi geçersiz`);
        if (
          [
            item.vat_rate,
            item.purchase_discount1,
            item.purchase_discount2,
            item.purchase_discount3,
            item.purchase_discount4,
          ].some((x) => !Number.isFinite(x) || x < 0 || x > 100)
        )
          issues.push(`Satır ${index}: KDV/iskonto 0–100 olmalı`);
        result.push(item);
      });
      setRows(result);
      setErrors(issues);
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  }
  async function save() {
    if (!rows || errors.length || busy) return;
    setBusy(true);
    try {
      for (let i = done; i < rows.length; i++) {
        const row = rows[i];
        if (!row) continue;
        const { data, error } = await supabase
          .from("products")
          .select("id")
          .eq("company_id", cid)
          .eq("sku", row.sku)
          .maybeSingle();
        if (error) throw error;
        const update: Partial<Row> = Object.fromEntries(columns.filter(([, header]) => headersPresent.has(header)).map(([key]) => [key, row[key]]));
        const r = data
          ? await supabase.from("products").update(update).eq("company_id", cid).eq("id", data.id)
          : await supabase.from("products").insert({ ...row, company_id: cid });
        if (r.error) throw Error(`Satır ${i + 2}: ${errMsg(r.error)}`);
        setDone(i + 1);
      }
      await qc.invalidateQueries();
      toast.success("Ürünler aktarıldı");
      setRows(null);
    } catch (e) {
      toast.error(errMsg(e));
      await qc.invalidateQueries();
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <input
        type="file"
        ref={input}
        hidden
        accept=".xlsx"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) read(file);
          e.target.value = "";
        }}
      />
      <Button variant="outline" disabled={busy} onClick={() => input.current?.click()}>
        <Upload className="size-4" />
        Excel'den aktar
      </Button>
      <Button variant="outline" disabled={busy} onClick={exportFile}>
        <Download className="size-4" />
        Excel'e aktar
      </Button>
      {rows && (
        <Dialog
          open
          onOpenChange={(o) => {
            if (!o && !busy) setRows(null);
          }}
        >
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Excel aktarımını onayla</DialogTitle>
            </DialogHeader>
            <p className="text-sm">
              {rows.length} ürün · Aynı SKU varsa kart güncellenir. Stok miktarları değişmez.
            </p>
            <p className="text-sm text-muted-foreground">
              {done} / {rows.length} tamamlandı
            </p>
            <div className="max-h-64 overflow-y-auto text-sm">
              {errors.length
                ? errors.map((x, i) => (
                    <p key={i} className="text-destructive">
                      {x}
                    </p>
                  ))
                : rows.slice(0, 20).map((r) => (
                    <div key={r.sku} className="flex gap-3 border-b py-2">
                      <span className="num">{r.sku}</span>
                      {r.name}
                    </div>
                  ))}
            </div>
            <DialogFooter>
              <Button variant="ghost" disabled={busy} onClick={() => setRows(null)}>
                Vazgeç
              </Button>
              <Button disabled={busy || !!errors.length || !rows.length} onClick={save}>
                {busy ? "Aktarılıyor…" : "Aktarımı başlat"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}
