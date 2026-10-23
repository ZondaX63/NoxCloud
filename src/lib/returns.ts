/** Orijinal satırlardan, iptal edilmemiş iadeler düşüldükten sonra kalan iade edilebilir miktar (satır id → miktar). */
export function returnableQuantities(
  items: { id: string; product_id: string; quantity: number | string }[],
  returned: { product_id: string; quantity: number | string }[],
) {
  const pool: Record<string, number> = {};
  for (const r of returned) pool[r.product_id] = (pool[r.product_id] ?? 0) + Number(r.quantity);
  const out: Record<string, number> = {};
  for (const it of items) {
    const used = Math.min(pool[it.product_id] ?? 0, Number(it.quantity));
    pool[it.product_id] = (pool[it.product_id] ?? 0) - used;
    out[it.id] = Math.max(0, Number(it.quantity) - used);
  }
  return out;
}
