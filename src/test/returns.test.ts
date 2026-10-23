import { describe, expect, it } from "vitest";
import { returnableQuantities } from "@/lib/returns";

describe("iade edilebilir miktar", () => {
  it("önceki kısmi iadeyi satılan miktardan düşer", () => {
    expect(returnableQuantities([{ id: "a", product_id: "p", quantity: 10 }], [{ product_id: "p", quantity: 4 }])).toEqual({ a: 6 });
  });
  it("tamamı iade edilen satırda kalan sıfırdır", () => {
    expect(returnableQuantities([{ id: "a", product_id: "p", quantity: 3 }], [{ product_id: "p", quantity: 3 }])).toEqual({ a: 0 });
  });
});
