import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export const CURRENCIES = ["TRY", "USD", "EUR", "GBP", "CHF", "JPY", "CNY"];

/** Her para birimi için en güncel TCMB Döviz Satış kuru. */
export function useLatestRates() {
  return useQuery({
    queryKey: ["fx-latest"],
    queryFn: async () => {
      const { data, error } = await supabase.from("exchange_rates").select("currency, forex_selling, rate_date").order("rate_date", { ascending: false }).limit(60);
      if (error) throw error;
      const map: Record<string, { rate: number; date: string }> = { TRY: { rate: 1, date: "" } };
      for (const r of data) if (!map[r.currency]) map[r.currency] = { rate: Number(r.forex_selling), date: r.rate_date };
      return map;
    },
    staleTime: 5 * 60_000,
  });
}

/** Dövizli fiyatın TL karşılığı; kur yoksa null. */
export function toTry(price: number, currency: string, rates: Record<string, { rate: number }> | undefined) {
  if (currency === "TRY") return price;
  const r = rates?.[currency]?.rate;
  return r ? Math.round(price * r * 100) / 100 : null;
}
