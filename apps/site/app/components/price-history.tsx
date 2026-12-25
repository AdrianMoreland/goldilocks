import { useEffect, useState, type KeyboardEvent, type PointerEvent } from "react";

import { en } from "../i18n/en";
import { formatEuroCents } from "../lib/format";
import { chartPositions, fetchPriceHistory, nearestIndex, pointsInRange, RANGES, type ClosePoint, type Range } from "../lib/price-history";
import type { Metal } from "../lib/store-types";

const day = new Intl.DateTimeFormat("en-IE", { timeZone: "UTC", day: "numeric", month: "short", year: "numeric" });
const formatDay = (date: string) => day.format(new Date(date));

/** Past market closes of one metal. Renders nothing until there are at least two to draw. */
export function PriceHistory({ metal }: { metal: Metal }) {
  const [loaded, setLoaded] = useState<{ metal: Metal; points: ClosePoint[] } | null>(null);
  const [range, setRange] = useState<Range>("1Y");
  const [active, setActive] = useState<number | null>(null);
  const [tableOpen, setTableOpen] = useState(false);

  useEffect(() => {
    let current = true;
    fetchPriceHistory(metal).then(
      (points) => current && setLoaded({ metal, points }),
      () => {},
    );
    return () => {
      current = false;
    };
  }, [metal]);

  const points = loaded?.metal === metal ? pointsInRange(loaded.points, range) : [];
  if (!loaded || loaded.metal !== metal || loaded.points.length < 2) return null;

  const at = chartPositions(points);
  const index = active === null ? points.length - 1 : Math.min(active, points.length - 1);
  const shown = points[index];
  const values = points.map((p) => p.eurPerOz);
  const name = en.filters.metals[metal];

  const onPointer = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    setActive(nearestIndex(at, ((e.clientX - box.left) / box.width) * 100));
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    setActive(Math.max(0, Math.min(points.length - 1, index + (e.key === "ArrowLeft" ? -1 : 1))));
  };

  return (
    <section aria-labelledby="price-history-title" className="bg-card mt-10 rounded-lg border p-4 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id="price-history-title" className="font-heading text-2xl">
            {en.priceHistory.title(name)}
          </h2>
          <p className="text-muted-foreground mt-1 text-sm">{en.priceHistory.subtitle(name)}</p>
        </div>
        <div role="group" aria-label={en.priceHistory.rangeLabel} className="flex gap-1">
          {(Object.keys(RANGES) as Range[]).map((r) => (
            <button
              key={r}
              type="button"
              aria-pressed={r === range}
              onClick={() => {
                setRange(r);
                setActive(null);
              }}
              className="aria-pressed:border-gold aria-pressed:text-gold-text text-muted-foreground rounded-md border px-3 py-1.5 text-sm font-medium aria-pressed:font-semibold"
            >
              {en.priceHistory.ranges[r]}
            </button>
          ))}
        </div>
      </div>

      {points.length < 2 || !shown ? (
        <p className="text-muted-foreground mt-4 text-sm">{en.priceHistory.tooFew}</p>
      ) : (
        <>
          <p aria-live="polite" className="mt-4 flex flex-wrap items-baseline gap-x-3">
            <span className="text-xl font-semibold tabular-nums">{formatEuroCents(shown.eurPerOz)}</span>
            <span className="text-muted-foreground text-sm">{en.priceHistory.closeOn(formatDay(shown.date))}</span>
          </p>
          <p className="text-muted-foreground mt-3 text-right text-xs tabular-nums">{en.priceHistory.high(formatEuroCents(Math.max(...values)))}</p>
          <div
            role="img"
            tabIndex={0}
            aria-label={en.priceHistory.chartLabel(name, formatDay(points[0]!.date), formatDay(points.at(-1)!.date))}
            onPointerMove={onPointer}
            onPointerDown={onPointer}
            onPointerLeave={(e) => e.pointerType === "mouse" && setActive(null)}
            onKeyDown={onKey}
            className="border-border relative mt-1 h-48 touch-pan-y border-y md:h-64"
          >
            <svg aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none" className="text-gold-text absolute inset-0 h-full w-full overflow-visible">
              <polyline fill="none" stroke="currentColor" strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinejoin="round" points={at.map((p) => `${p.x},${p.y}`).join(" ")} />
            </svg>
            {active !== null && <span aria-hidden="true" className="bg-muted-foreground/50 pointer-events-none absolute inset-y-0 w-px" style={{ left: `${at[index]!.x}%` }} />}
            <span aria-hidden="true" className="bg-gold-text ring-card pointer-events-none absolute size-2 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2" style={{ left: `${at[index]!.x}%`, top: `${at[index]!.y}%` }} />
          </div>
          <p className="text-muted-foreground mt-1 text-right text-xs tabular-nums">{en.priceHistory.low(formatEuroCents(Math.min(...values)))}</p>
          <div className="text-muted-foreground flex justify-between text-xs">
            <span>{formatDay(points[0]!.date)}</span>
            <span>{formatDay(points.at(-1)!.date)}</span>
          </div>

          <details className="mt-4 text-sm" onToggle={(e) => setTableOpen(e.currentTarget.open)}>
            <summary className="text-gold-text cursor-pointer font-medium">{en.priceHistory.table}</summary>
            {tableOpen && (
              <div className="mt-2 max-h-64 overflow-y-auto">
                <table className="w-full tabular-nums">
                  <thead>
                    <tr className="text-muted-foreground text-left">
                      <th className="py-1 font-medium">{en.priceHistory.date}</th>
                      <th className="py-1 text-right font-medium">{en.priceHistory.close}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...points].reverse().map((p) => (
                      <tr key={p.date} className="border-t">
                        <td className="py-1">{formatDay(p.date)}</td>
                        <td className="py-1 text-right">{formatEuroCents(p.eurPerOz)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </details>
        </>
      )}
      <p className="text-muted-foreground mt-4 text-xs">{en.priceHistory.notice}</p>
    </section>
  );
}
