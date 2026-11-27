import type { LineInput } from "@/lib/format";

const r2 = (n: number) => Math.round(n * 100) / 100;

/** Oran bazlı KDV matrahı/tutarı (calcTotals ile aynı yuvarlama). */
export function vatBreakdown(lines: LineInput[]) {
  const map = new Map<number, { base: number; vat: number }>();
  for (const l of lines) {
    const gross = r2(l.quantity * l.unit_price);
    const net = r2(gross * (1 - l.discount_rate / 100) * (1 - (l.discount_rate2 ?? 0) / 100) * (1 - (l.discount_rate3 ?? 0) / 100) * (1 - (l.discount_rate4 ?? 0) / 100));
    const cur = map.get(l.vat_rate) ?? { base: 0, vat: 0 };
    cur.base = r2(cur.base + net); cur.vat = r2(cur.vat + r2((net * l.vat_rate) / 100));
    map.set(l.vat_rate, cur);
  }
  return [...map.entries()].sort((a, b) => a[0] - b[0]).map(([rate, v]) => ({ rate, ...v }));
}

/** Sıfır olmayan iskontoları "İsk. n: %x" olarak döndürür. */
export function discountLabels(rates: (number | string | null | undefined)[]) {
  return rates.map((r, i) => ({ i: i + 1, r: Number(r) || 0 })).filter((x) => x.r > 0).map((x) => `İsk. ${x.i}: %${x.r}`);
}

/** Belge türüne uygun imza alanları. */
export function signatureLabels(type: string) {
  if (type === "offer") return ["Hazırlayan", "Müşteri Onayı"];
  if (type.endsWith("_order")) return ["Siparişi Veren", "Siparişi Alan"];
  if (type.endsWith("_return")) return ["İade Eden", "Teslim Alan"];
  return ["Teslim Eden", "Teslim Alan"];
}

/** Termal fişi güvenilir şekilde yazdırır: sınıf baskı bittikten sonra kaldırılır. */
export function printThermal() {
  document.body.classList.add("thermal-print");
  window.addEventListener("afterprint", () => document.body.classList.remove("thermal-print"), { once: true });
  window.print();
}
