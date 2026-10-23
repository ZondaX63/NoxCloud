import { describe, expect, it } from "vitest";
import { mainWarehouseQuantity } from "@/lib/warehouses";

describe("ana depo miktarı", () => {
  it("toplam stoktan diğer depolardakini düşer", () => {
    expect(mainWarehouseQuantity(10, [{ quantity: 3 }, { quantity: 2 }])).toBe(5);
  });
});
