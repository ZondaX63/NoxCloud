import type { Tables } from "@/integrations/supabase/types";
export type Product = Tables<"products">;
export type Rates = Record<string, { rate: number }>;
export function discountedCost(
  p: Pick<
    Product,
    | "purchase_price"
    | "purchase_discount1"
    | "purchase_discount2"
    | "purchase_discount3"
    | "purchase_discount4"
  >,
) {
  return [
    p.purchase_discount1,
    p.purchase_discount2,
    p.purchase_discount3,
    p.purchase_discount4,
  ].reduce((v, d) => v * (1 - Number(d) / 100), Number(p.purchase_price));
}
export function productPricing(p: Product, rates?: Rates) {
  const costRate = p.cost_currency === "TRY" ? 1 : rates?.[p.cost_currency]?.rate;
  const saleRate = p.currency === "TRY" ? 1 : rates?.[p.currency]?.rate;
  const cost = costRate ? discountedCost(p) * costRate : null;
  const suggested =
    cost === null
      ? null
      : Math.round(cost * (1 + Number(p.target_profit_percent) / 100) * 100) / 100;
  const sale =
    p.pricing_mode === "auto"
      ? suggested
      : saleRate
        ? Math.round(Number(p.sale_price) * saleRate * 100) / 100
        : null;
  const profit = cost === null || sale === null ? null : sale - cost;
  return {
    cost,
    suggested,
    sale,
    profit,
    final: sale === null ? null : Math.round(sale * (1 + Number(p.vat_rate) / 100) * 100) / 100,
    markup: cost && profit !== null ? (profit / cost) * 100 : null,
    margin: sale && profit !== null ? (profit / sale) * 100 : null,
  };
}
export function parseCodes(value: string) {
  return [
    ...new Set(
      value
        .split(/[,;\n]/)
        .map((x) => x.trim())
        .filter(Boolean),
    ),
  ];
}
