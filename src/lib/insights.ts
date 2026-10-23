/** Saf hesaplar: vade yaşlandırma ve satın alma önerisi (UI ve testler ortak kullanır). */
export const RECEIVABLE_TYPES = ["sale_invoice", "pos_sale", "purchase_return"];
export const PAYABLE_TYPES = ["purchase_invoice", "sales_return"];
export const BUCKETS = ["Vadesi gelmedi", "0–30 gün", "31–60 gün", "61–90 gün", "90+ gün"] as const;

export type AgingDoc = { id: string; type: string; status: string; grand_total: number | string; paid_amount: number | string; due_date: string | null; doc_date: string; business_partner_id: string | null };

export function bucketIndex(due: string | null, docDate: string, today: Date): number {
  const ref = new Date(due ?? docDate);
  const days = Math.floor((today.getTime() - ref.getTime()) / 86400000);
  if (days <= 0) return 0;
  if (days <= 30) return 1;
  if (days <= 60) return 2;
  if (days <= 90) return 3;
  return 4;
}

export type AgingRow = { partnerId: string; side: "receivable" | "payable"; buckets: number[]; total: number };

export function agingReport(docs: AgingDoc[], today = new Date()): AgingRow[] {
  const map = new Map<string, AgingRow>();
  for (const d of docs) {
    if (!["approved", "partially_paid"].includes(d.status) || !d.business_partner_id) continue;
    const side = RECEIVABLE_TYPES.includes(d.type) ? "receivable" : PAYABLE_TYPES.includes(d.type) ? "payable" : null;
    if (!side) continue;
    const open = Math.round((Number(d.grand_total) - Number(d.paid_amount)) * 100) / 100;
    if (open <= 0) continue;
    const key = `${side}:${d.business_partner_id}`;
    const row = map.get(key) ?? { partnerId: d.business_partner_id, side, buckets: [0, 0, 0, 0, 0], total: 0 };
    const bi = bucketIndex(d.due_date, d.doc_date, today);
    row.buckets[bi] = (row.buckets[bi] ?? 0) + open;
    row.total += open;
    map.set(key, row);
  }
  return [...map.values()].sort((a, b) => b.total - a.total);
}

/** Bu değerin üstündeki kritik seviye, eski aktarımdan kalan hatalı veri sayılır (ör. barkod girilmiş). */
export const MAX_SANE_CRITICAL = 10000;

export type SuggestProduct = { id: string; quantity: number | string; critical_stock_level: number | string; is_active: boolean };
export type Suggestion = { productId: string; stock: number; critical: number; sold: number; dailyRate: number; suggested: number };

/** Kritik seviyenin altındaki/eşitindeki ürünler için: hedef = max(kritik×2, günlük satış × kapsama günü). */
export function purchaseSuggestions(products: SuggestProduct[], soldByProduct: Map<string, number>, periodDays = 90, coverDays = 30): Suggestion[] {
  const out: Suggestion[] = [];
  for (const p of products) {
    if (!p.is_active) continue;
    const stock = Number(p.quantity), critical = Number(p.critical_stock_level);
    if (critical > MAX_SANE_CRITICAL) continue;
    const sold = soldByProduct.get(p.id) ?? 0;
    const dailyRate = sold / periodDays;
    if (stock > critical && !(dailyRate > 0 && stock < dailyRate * 7)) continue;
    if (critical <= 0 && sold <= 0) continue;
    const target = Math.max(critical * 2, Math.ceil(dailyRate * coverDays));
    const suggested = Math.max(0, Math.ceil(target - stock));
    if (suggested > 0) out.push({ productId: p.id, stock, critical, sold, dailyRate, suggested });
  }
  return out.sort((a, b) => a.stock - a.critical - (b.stock - b.critical));
}
