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
