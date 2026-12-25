import { describe, expect, it, vi } from "vitest";

import { chartPositions, fetchPriceHistory, nearestIndex, pointsInRange } from "./price-history";

const points = [
  { date: "2024-12-02", eurPerOz: 2000 },
  { date: "2026-11-02", eurPerOz: 3500 },
  { date: "2026-12-02", eurPerOz: 3000 },
];

describe("price history", () => {
  it("asks for one metal and checks the answer", async () => {
    const fetcher = vi.fn(async () => new Response(JSON.stringify({ metal: "GOLD", points })));
    expect(await fetchPriceHistory("gold", fetcher as typeof fetch, "https://api.example")).toEqual(points);
    expect(fetcher).toHaveBeenCalledWith("https://api.example/public/price-history?metal=GOLD", expect.anything());
  });

  it("has nothing without an API, and fails on an error answer", async () => {
    expect(await fetchPriceHistory("gold", fetch, "")).toEqual([]);
    const fetcher = async () => new Response("", { status: 500 });
    await expect(fetchPriceHistory("gold", fetcher as typeof fetch, "https://api.example")).rejects.toThrow("500");
  });

  it("cuts the range back from the newest close", () => {
    expect(pointsInRange(points, "1M")).toEqual(points.slice(1));
    expect(pointsInRange(points, "1Y")).toEqual(points.slice(1));
    expect(pointsInRange(points, "5Y")).toEqual(points);
    expect(pointsInRange([], "1Y")).toEqual([]);
  });

  it("places points by date and price, and finds the nearest", () => {
    const at = chartPositions(points);
    expect(at[0]).toEqual({ x: 0, y: 100 });
    expect(at[1]!.y).toBe(0);
    expect(at[1]!.x).toBeGreaterThan(90);
    expect(at[2]!.x).toBe(100);
    expect(nearestIndex(at, 20)).toBe(0);
    expect(nearestIndex(at, 99)).toBe(2);
  });
});
