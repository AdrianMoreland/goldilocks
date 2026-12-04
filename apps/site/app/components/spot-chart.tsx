import { formatEuro, formatEuroCents } from "../lib/format";

/**
 * A simple 24-hour line of a metal's spot price, drawn as SVG with the range in text beside it. With too little data it
 * says so instead of drawing a guess.
 */
export function SpotChart({ points, label, className = "" }: { points: number[]; label: string; className?: string }) {
  if (points.length < 2) {
    return (
      <div role="status" className={`bg-muted text-muted-foreground flex h-48 items-center justify-center rounded-lg px-4 text-center text-sm ${className}`}>
        The 24-hour chart is not available right now.
      </div>
    );
  }
  const W = 640;
  const H = 220;
  const PAD = 12;
  const min = Math.min(...points);
  const max = Math.max(...points);
  const span = max - min || 1;
  const x = (i: number) => PAD + (i / (points.length - 1)) * (W - PAD * 2);
  const y = (v: number) => H - PAD - ((v - min) / span) * (H - PAD * 2);
  const line = points.map((p, i) => `${x(i).toFixed(1)},${y(p).toFixed(1)}`).join(" ");
  const area = `${PAD},${H - PAD} ${line} ${W - PAD},${H - PAD}`;
  const fmt = min < 100 ? formatEuroCents : formatEuro;
  return (
    <figure className={className}>
      <svg role="img" aria-label={`${label} spot price over the last 24 hours, from ${fmt(min)} to ${fmt(max)} per ounce`} viewBox={`0 0 ${W} ${H}`} className="bg-card h-auto w-full rounded-lg border">
        <polygon points={area} className="fill-gold/15" />
        <polyline points={line} fill="none" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" className="stroke-gold-text" />
      </svg>
      <figcaption className="text-muted-foreground mt-2 flex flex-wrap justify-between gap-x-4 text-xs tabular-nums">
        <span>Last 24 hours, euro per troy ounce</span>
        <span>
          Low {fmt(min)} · High {fmt(max)}
        </span>
      </figcaption>
    </figure>
  );
}
