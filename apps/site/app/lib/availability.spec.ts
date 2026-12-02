import { describe, expect, it } from "vitest";

import { stockLabel } from "./availability";

describe("stockLabel", () => {
  it("names the branches holding the product, in branch order, never a count", () => {
    expect(stockLabel({ availability: "in-stock", branches: ["DU"] })).toBe("In stock · Dublin");
    expect(stockLabel({ availability: "in-stock", branches: ["DU", "CO"] })).toBe("In stock · Dublin, Cork");
    expect(stockLabel({ availability: "in-stock", branches: [] })).toBe("In stock");
  });

  it("gives the supplier lead time and the unavailable state", () => {
    expect(stockLabel({ availability: "supplier-order", branches: [] })).toBe("Supplier order · 7 to 10 days");
    expect(stockLabel({ availability: "unavailable", branches: [] })).toBe("Unavailable");
  });
});
