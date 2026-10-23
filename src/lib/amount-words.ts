const ONES = ["", "Bir", "İki", "Üç", "Dört", "Beş", "Altı", "Yedi", "Sekiz", "Dokuz"];
const TENS = ["", "On", "Yirmi", "Otuz", "Kırk", "Elli", "Altmış", "Yetmiş", "Seksen", "Doksan"];
const SCALES = ["", "Bin", "Milyon", "Milyar", "Trilyon"];

function hundreds(n: number) {
  const h = Math.floor(n / 100), t = Math.floor((n % 100) / 10), o = n % 10;
  return (h ? (h === 1 ? "" : ONES[h]) + "Yüz" : "") + TENS[t] + ONES[o];
}

export function integerToTurkishWords(n: number): string {
  n = Math.floor(Math.abs(n));
  if (n === 0) return "Sıfır";
  const parts: string[] = [];
  let scale = 0;
  while (n > 0) {
    const chunk = n % 1000;
    if (chunk) parts.unshift(scale === 1 && chunk === 1 ? "Bin" : hundreds(chunk) + SCALES[scale]);
    n = Math.floor(n / 1000);
    scale++;
  }
  return parts.join("");
}

/** "Yalnız BinİkiYüzOtuzTürkLirasıKırkBeşKuruş" style legal amount text. */
export function amountInWords(value: number | string, currency = "TRY") {
  const cents = Math.round(Math.abs(Number(value) || 0) * 100);
  const lira = Math.floor(cents / 100), kurus = cents % 100;
  const unit = currency === "TRY" ? ["Türk Lirası", "Kuruş"] : [currency, "Cent"];
  return `Yalnız ${integerToTurkishWords(lira)} ${unit[0]}${kurus ? ` ${integerToTurkishWords(kurus)} ${unit[1]}` : ""}`;
}
