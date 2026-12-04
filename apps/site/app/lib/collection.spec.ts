import { describe, expect, it } from "vitest";

import { getBranch } from "../config/company";
import { nearestSource, readinessAt, readinessForAll, soonestBranch } from "./collection";
import type { StoreProduct } from "./store-types";

const make = (over: Partial<StoreProduct> & { id: string }): StoreProduct => ({
  slug: over.id,
  sku: over.id,
  name: over.id,
  metal: "gold",
  type: "coin",
  weightGrams: 31.1,
  mint: null,
  sellPrice: 3400,
  pricePerGram: 109,
  availability: "in-stock",
  branches: [],
  ...over,
});

// Wednesday 2 December 2026, 10:00 in Dublin.
const now = new Date("2026-12-02T10:00:00Z");
const day = (d: Date | null) => d?.toISOString().slice(0, 10);

const coinInDublin = make({ id: "coin", branches: ["DU"] });
const barInCork = make({ id: "bar", type: "bar", branches: ["CO"] });
const supplier = make({ id: "supplier", availability: "supplier-order" });

describe("nearestSource", () => {
  it("prefers the shortest move", () => {
    expect(nearestSource(["CO", "DU"], "BL")).toBe("DU");
    expect(nearestSource(["CO"], "BL")).toBe("CO");
    expect(nearestSource([], "BL")).toBeUndefined();
  });
});

describe("readinessAt", () => {
  it("marks items held at the branch as here and moves the rest from the nearest branch", () => {
    const at = readinessAt(getBranch("DU")!, [coinInDublin, barInCork], now);
    expect(at.lines.map((l) => [l.kind, l.from, day(l.ready)])).toEqual([
      ["here", undefined, "2026-12-03"],
      ["moved", "CO", "2026-12-07"], // 1 + 2 business days, over the weekend
    ]);
    expect(day(at.readyBy)).toBe("2026-12-07");
  });

  it("moves between the Dublin branches in one day", () => {
    const at = readinessAt(getBranch("BL")!, [coinInDublin], now);
    expect(at.lines[0]).toMatchObject({ kind: "moved", from: "DU" });
    expect(day(at.readyBy)).toBe("2026-12-04");
  });

  it("allows the supplier's longest time for supplier orders, and nothing for unavailable items", () => {
    const at = readinessAt(getBranch("CO")!, [supplier], now);
    expect(at.lines[0]!.kind).toBe("supplier");
    expect(day(at.readyBy)).toBe("2026-12-31"); // 28 days, then 1 business day
    expect(readinessAt(getBranch("CO")!, [make({ id: "x", availability: "unavailable" })], now).readyBy).toBeNull();
  });
});

describe("soonestBranch", () => {
  it("picks the branch where everything is ready first", () => {
    expect(soonestBranch(readinessForAll([barInCork], now))).toBe("CO");
    expect(soonestBranch(readinessForAll([coinInDublin, barInCork], now))).toBe("DU");
  });
});
