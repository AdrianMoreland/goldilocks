import { formatEuro, formatEuroCents, formatSignedPercent } from "../../lib/format";
import type { TickerPrice } from "../../lib/store-types";

const hhmm = new Intl.DateTimeFormat("en-IE", { timeZone: "Europe/Dublin", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

/** "14:32" in Irish time, or "" when the date is not usable. */
export const updatedAt = (asOf: string): string => {
  const d = new Date(asOf);
  return Number.isNaN(d.getTime()) ? "" : hhmm.format(d);
};

/** A 56 x 18 line of recent history. Drawn only when there are at least two points; its direction is also in the text beside it. */
export function MiniLine({ points }: { points: number[] }) {
  if (points.length < 2) return null;
  const W = 56;
  const H = 18;
  const min = Math.min(...points);
  const span = Math.max(...points) - min || 1;
  const d = points.map((p, i) => `${((i / (points.length - 1)) * W).toFixed(1)},${(H - 1.5 - ((p - min) / span) * (H - 3)).toFixed(1)}`).join(" ");
  const up = points[points.length - 1]! >= points[0]!;
  return (
    <svg aria-hidden="true" width={W} height={H} viewBox={`0 0 ${W} ${H}`} className={`shrink-0 ${up ? "text-[var(--gain)]" : "text-[var(--loss)]"}`}>
      <polyline fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" points={d} />
    </svg>
  );
}

/**
 * The strip above the heading: each metal's spot price per ounce, a little history line when the catalogue sends
 * history, the day change with its sign, and when prices were last updated.
 */
export function SpotStrip({ prices, asOf, loading, stale }: { prices: readonly TickerPrice[]; asOf: string; loading: boolean; stale: boolean }) {
  const time = updatedAt(asOf);
  return (
    <div role="region" aria-label="Spot prices" className="bg-panel border-hairline border-b">
      <div className="mx-auto flex max-w-[1312px] items-center gap-x-6 overflow-x-auto px-4 py-2 text-sm whitespace-nowrap [scrollbar-width:none] sm:px-6 lg:px-8 xl:px-20">
        {loading ? (
          <span className="text-muted-foreground">Loading today&apos;s prices.</span>
        ) : (
          <>
            <ul className="flex flex-1 items-center gap-x-6">
              {prices.map((p) => (
                <li key={p.metal} className="flex shrink-0 items-center gap-2 tabular-nums">
                  <span className="text-muted-foreground">{p.label}</span>
                  <span className="font-semibold">
                    {p.metal === "silver" ? formatEuroCents(p.price) : formatEuro(p.price)}
                    <span className="text-muted-foreground font-normal">/oz</span>
                  </span>
                  {p.history && p.history.length > 1 && <MiniLine points={p.history} />}
                  <span className={`text-xs font-medium ${p.changePercent < 0 ? "text-[var(--loss)]" : p.changePercent > 0 ? "text-[var(--gain)]" : "text-muted-foreground"}`}>{formatSignedPercent(p.changePercent)}</span>
                </li>
              ))}
            </ul>
            <span className="text-muted-foreground ml-auto shrink-0 text-xs tabular-nums">{stale ? "delayed" : time ? `updated ${time}` : ""}</span>
          </>
        )}
      </div>
    </div>
  );
}
