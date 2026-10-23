import { describe, expect, it } from "vitest";
import { amountInWords, integerToTurkishWords } from "@/lib/amount-words";

describe("amountInWords", () => {
  it("writes Turkish numbers without 'Bir' before Yüz/Bin", () => {
    expect(integerToTurkishWords(1100)).toBe("BinYüz");
    expect(integerToTurkishWords(2_345_678)).toBe("İkiMilyonÜçYüzKırkBeşBinAltıYüzYetmişSekiz");
  });
  it("adds kuruş and rounds to cents", () => {
    expect(amountInWords(1230.456)).toBe("Yalnız BinİkiYüzOtuz Türk Lirası KırkAltı Kuruş");
    expect(amountInWords(0)).toBe("Yalnız Sıfır Türk Lirası");
  });
});
