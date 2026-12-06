export function money(value: number | string | null | undefined, currency = "TRY") {
  const n = Number(value ?? 0);
  return new Intl.NumberFormat("tr-TR", { style: "currency", currency, minimumFractionDigits: 2 }).format(n);
}

export function qty(value: number | string | null | undefined) {
  return new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 3 }).format(Number(value ?? 0));
}

export function dateTime(value: string | null | undefined) {
  if (!value) return "-";
  return new Date(value).toLocaleString("tr-TR", { dateStyle: "short", timeStyle: "short" });
}

/** Her form açılışında bir kez üretilir; aynı form tekrar gönderilirse sunucu mükerrer kaydı engeller. */
export function newOperationKey() {
  return crypto.randomUUID();
}

export function errMsg(e: unknown) {
  if (e && typeof e === "object" && "message" in e) return String((e as { message: string }).message);
  return "Beklenmeyen bir hata oluştu";
}

export const ACCOUNT_TYPE_LABEL: Record<string, string> = {
  cash: "Nakit Kasa",
  bank: "Banka",
  credit_card: "Kredi Kartı",
  other: "Diğer",
};

export const TX_TYPE_LABEL: Record<string, string> = {
  opening: "Açılış",
  income: "Para Girişi",
  expense: "Para Çıkışı",
  transfer_in: "Virman (Giriş)",
  transfer_out: "Virman (Çıkış)",
  collection: "Tahsilat",
  payment: "Ödeme",
  reversal: "İptal",
};

export const PARTNER_TYPE_LABEL: Record<string, string> = {
  customer: "Müşteri",
  supplier: "Tedarikçi",
  both: "Müşteri + Tedarikçi",
};

export const STOCK_TYPE_LABEL: Record<string, string> = {
  manual_in: "Giriş",
  manual_out: "Çıkış",
  adjustment: "Düzeltme",
  purchase_invoice: "Alış Faturası",
  sales_invoice: "Satış Faturası",
  pos_sale: "Perakende Satış",
  return: "İade",
  reversal: "İptal",
  inventory_count: "Sayım",
};

export const TX_INFLOW = new Set(["opening", "income", "transfer_in", "collection"]);

export const DOC_TYPE_LABEL: Record<string, string> = {
  pos_sale: "POS Satışı",
  sale_invoice: "Satış Faturası",
  purchase_invoice: "Alış Faturası",
  sales_return: "Satış İade Faturası",
  purchase_return: "Alış İade Faturası",
  sale_order: "Satış Siparişi",
  purchase_order: "Alış Siparişi",
  offer: "Teklif",
};

export const DOC_STATUS_LABEL: Record<string, string> = {
  draft: "Taslak",
  approved: "Onaylı",
  cancelled: "İptal",
  sent: "Gönderildi",
  paid: "Ödendi",
  partially_paid: "Kısmi Ödendi",
  completed: "Tamamlandı",
  rejected: "Reddedildi",
};

/** Satış tarafı belgeler müşteri, alış tarafı belgeler tedarikçi ile kesilir. */
export function docSide(type: string): "sale" | "purchase" {
  return ["purchase_invoice", "purchase_return", "purchase_order"].includes(type) ? "purchase" : "sale";
}

export type LineInput = { quantity: number; unit_price: number; discount_rate: number; discount_rate2?: number; discount_rate3?: number; discount_rate4?: number; vat_rate: number };

/** Sunucudaki document_create ile aynı yuvarlama: satır bazında 2 hane. */
export function calcTotals(lines: LineInput[]) {
  const r2 = (n: number) => Math.round(n * 100) / 100;
  let subtotal = 0, discount = 0, vat = 0;
  for (const l of lines) {
    const gross = r2(l.quantity * l.unit_price);
    const net = r2(gross * (1 - l.discount_rate / 100) * (1 - (l.discount_rate2 ?? 0) / 100) * (1 - (l.discount_rate3 ?? 0) / 100) * (1 - (l.discount_rate4 ?? 0) / 100));
    subtotal += gross; discount += gross - net; vat += r2((net * l.vat_rate) / 100);
  }
  return { subtotal: r2(subtotal), discount: r2(discount), vat: r2(vat), grand: r2(subtotal - discount + vat) };
}

/** Gün seçilen formlarda saat kaymasını önler: bugünse şu anki saat, değilse yerel öğlen. */
export function dateInputToIso(day: string) {
  const now = new Date();
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  return day === local ? now.toISOString() : new Date(`${day}T12:00:00`).toISOString();
}
