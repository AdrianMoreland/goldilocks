import { describe, expect, it } from "vitest";

import { secondsToNextPoll } from "./catalog";
import { priceFacts } from "./price-facts";
import type { TickerPrice } from "./store-types";

const spot: TickerPrice[] = [{ metal: "gold", label: "Gold", price: 3110.35, changePercent: 0 }];
const bar = { metal: "gold", weightGrams: 10, sellPrice: 1080 } as const;

describe("priceFacts", () => {
  it("splits the price into the metal value at spot and the rest", () => {
    expect(priceFacts(bar, spot)).toEqual({ metalValue: 1000, spot: 3110.35, aboveMetal: 80 });
  });

  it("shows no remainder when a last known price sits at or under the metal value", () => {
    expect(priceFacts({ ...bar, sellPrice: 990 }, spot)?.aboveMetal).toBeNull();
  });

  it("gives nothing without a price, a spot for the metal or a weight", () => {
    expect(priceFacts({ ...bar, sellPrice: null }, spot)).toBeNull();
    expect(priceFacts({ ...bar, metal: "silver" }, spot)).toBeNull();
    expect(priceFacts({ ...bar, weightGrams: 0 }, spot)).toBeNull();
  });
});

describe("secondsToNextPoll", () => {
  it("counts down each interval from when polling started", () => {
    expect(secondsToNextPoll(1000, 1000, 60_000)).toBe(60);
    expect(secondsToNextPoll(1000, 19_500, 60_000)).toBe(42);
    expect(secondsToNextPoll(1000, 60_999, 60_000)).toBe(1);
    expect(secondsToNextPoll(1000, 61_000, 60_000)).toBe(60);
  });
});
