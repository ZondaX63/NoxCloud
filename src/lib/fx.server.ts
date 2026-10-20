// TCMB günlük kurlarını çekip kaydeder. Yalnızca sunucuda kullanılır.
export const TRACKED_CURRENCIES = ["USD", "EUR", "GBP", "CHF", "JPY", "CNY"];

export function parseTcmbXml(xml: string) {
  const dateMatch = /Date="(\d{2})\/(\d{2})\/(\d{4})"/.exec(xml);
  if (!dateMatch) throw new Error("TCMB tarih bilgisi okunamadı");
  const rateDate = `${dateMatch[3]}-${dateMatch[1]}-${dateMatch[2]}`;
  const rows: { rate_date: string; currency: string; forex_buying: number | null; forex_selling: number; source: string }[] = [];
  const re = /<Currency[^>]*CurrencyCode="([A-Z]{3})"[^>]*>([\s\S]*?)<\/Currency>/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(xml))) {
    const code = m[1]!;
    const body = m[2]!;
    if (!TRACKED_CURRENCIES.includes(code)) continue;
    const unit = Number(/<Unit>([\d.]+)<\/Unit>/.exec(body)?.[1] ?? 1) || 1;
    const sell = Number(/<ForexSelling>([\d.]+)<\/ForexSelling>/.exec(body)?.[1]);
    const buy = Number(/<ForexBuying>([\d.]+)<\/ForexBuying>/.exec(body)?.[1]);
    if (!sell) continue;
    rows.push({ rate_date: rateDate, currency: code, forex_selling: sell / unit, forex_buying: buy ? buy / unit : null, source: "TCMB" });
  }
  return rows;
}

export async function refreshTcmbRates() {
  const res = await fetch("https://www.tcmb.gov.tr/kurlar/today.xml", { headers: { accept: "application/xml" } });
  if (!res.ok) throw new Error(`TCMB yanıt vermedi (${res.status})`);
  const rows = parseTcmbXml(await res.text());
  if (!rows.length) throw new Error("TCMB kurları bulunamadı");
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { error } = await supabaseAdmin.from("exchange_rates").upsert(rows, { onConflict: "rate_date,currency" });
  if (error) throw new Error(error.message);
  return { date: rows[0]!.rate_date, count: rows.length };
}
