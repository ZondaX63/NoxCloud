/** Ana depo miktarı = toplam stok − diğer depolara ayrılan miktar. */
export function mainWarehouseQuantity(total: number | string, others: { quantity: number | string }[]) {
  return Number(total) - others.reduce((s, o) => s + Number(o.quantity), 0);
}
