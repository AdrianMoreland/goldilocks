import { publicPriceHistorySchema, type PublicPriceHistory } from "@goldilocks/shared-types";

import { API_URL } from "./catalog";
import type { Metal } from "./store-types";

export type ClosePoint = PublicPriceHistory["points"][number];

export const RANGES = { "1M": 31, "1Y": 366, "5Y": 5 * 366 } as const;
export type Range = keyof typeof RANGES;

/** The stored closes of one metal (GET /public/price-history). Without an API URL there are none. */
export async function fetchPriceHistory(metal: Metal, fetcher: typeof fetch = fetch, apiUrl: string = API_URL): Promise<ClosePoint[]> {
  if (!apiUrl) return [];
  const res = await fetcher(`${apiUrl}/public/price-history?metal=${metal.toUpperCase()}`, { headers: { Accept: "application/json" } });
  if (!res.ok) throw new Error(`price history ${res.status}`);
  return publicPriceHistorySchema.parse(await res.json()).points;
}

const DAY_MS = 86_400_000;
const time = (p: ClosePoint) => Date.parse(p.date);

/** The points within the range, counted back from the newest close (not from today). */
export function pointsInRange(points: ClosePoint[], range: Range): ClosePoint[] {
  const last = points.at(-1);
  if (!last) return [];
  const from = time(last) - RANGES[range] * DAY_MS;
  return points.filter((p) => time(p) >= from);
}

/** Positions in percent of the plot, x by date (older closes are weekly, so not by position in the list). */
export function chartPositions(points: ClosePoint[]): { x: number; y: number }[] {
  if (points.length === 0) return [];
  const values = points.map((p) => p.eurPerOz);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const start = time(points[0]!);
  const span = time(points.at(-1)!) - start;
  return points.map((p) => ({
    x: span === 0 ? 50 : ((time(p) - start) / span) * 100,
    y: max === min ? 50 : 100 - ((p.eurPerOz - min) / (max - min)) * 100,
  }));
}

export function nearestIndex(positions: { x: number }[], x: number): number {
  let best = 0;
  positions.forEach((p, i) => {
    if (Math.abs(p.x - x) < Math.abs(positions[best]!.x - x)) best = i;
  });
  return best;
}
