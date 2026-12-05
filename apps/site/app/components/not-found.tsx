import { useEffect, useState } from "react";
import { Link } from "react-router";

const LINKS = [
  { label: "Buy", to: "/buy/", text: "Coins and bars, priced live." },
  { label: "Sell", to: "/sell-gold/", text: "Get an estimate for your gold." },
  { label: "Prices", to: "/prices/", text: "Gold, silver, platinum and palladium." },
  { label: "Contact", to: "/contact/", text: "Call or write to the team." },
] as const;

/** Headings the needle swings between while the page is idle. */
const HEADINGS = [38, -24, 112, 64, 196, 10, -70];

/**
 * The compass: the needle drifts between headings (devl not-found pattern). The drift is a CSS transition on a
 * turn that a timer changes; under prefers-reduced-motion it stays still.
 */
function Compass() {
  const [angle, setAngle] = useState(HEADINGS[0]!);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let i = 0;
    const t = setInterval(() => {
      i = (i + 1) % HEADINGS.length;
      setAngle(HEADINGS[i]!);
    }, 2200);
    return () => clearInterval(t);
  }, []);
  const ticks = Array.from({ length: 36 }, (_, i) => i * 10);
  return (
    <svg aria-hidden="true" viewBox="0 0 200 200" className="size-full overflow-visible">
      <circle cx="100" cy="100" r="92" className="fill-card stroke-border" strokeWidth="1.5" />
      <circle cx="100" cy="100" r="74" className="fill-muted stroke-border" strokeWidth="1" />
      {ticks.map((t) => (
        <line key={t} x1="100" x2="100" y1="12" y2={t % 90 === 0 ? 22 : 18} strokeLinecap="round" strokeWidth={t % 90 === 0 ? 2 : 1.25} transform={`rotate(${t} 100 100)`} className={t % 90 === 0 ? "stroke-foreground/50" : "stroke-foreground/15"} />
      ))}
      {(
        [
          ["N", 100, 42],
          ["E", 158, 104],
          ["S", 100, 166],
          ["W", 42, 104],
        ] as const
      ).map(([l, x, y]) => (
        <text key={l} x={x} y={y} textAnchor="middle" className={`text-[11px] font-medium ${l === "N" ? "fill-gold-text" : "fill-muted-foreground"}`}>
          {l}
        </text>
      ))}
      <g style={{ transform: `rotate(${angle}deg)`, transformOrigin: "100px 100px", transition: "transform 1.4s cubic-bezier(0.23, 1, 0.32, 1)" }} className="motion-reduce:!transition-none">
        <path d="M100 48 L109 100 L91 100 Z" className="fill-gold" />
        <path d="M100 152 L109 100 L91 100 Z" className="fill-foreground/25" />
      </g>
      <circle cx="100" cy="100" r="6" className="fill-card stroke-foreground/30" strokeWidth="1.5" />
      <circle cx="100" cy="100" r="2" className="fill-foreground/50" />
    </svg>
  );
}

/** The 404 body: the compass, a plain message with the address that was not found, and the four main places. */
export function NotFound({ path }: { path: string }) {
  return (
    <div className="mx-auto max-w-[1312px] px-4 py-12 sm:px-6 sm:py-20 lg:px-8 xl:px-20">
      <div className="bg-card overflow-hidden rounded-3xl border">
        <div className="grid items-center gap-8 p-6 sm:p-10 md:grid-cols-[240px_1fr] md:gap-12">
          <div className="mx-auto size-48 md:size-60">
            <Compass />
          </div>
          <div>
            <p className="text-gold-text text-xs font-semibold tracking-widest uppercase">Error 404</p>
            <h1 className="font-heading mt-2 text-3xl leading-tight sm:text-4xl">This page wandered off</h1>
            <p className="text-muted-foreground mt-3 leading-7">
              We could not find <code className="bg-muted rounded-md px-1.5 py-0.5 text-sm break-all">{path}</code>. It may have moved, or the link has a typo.
            </p>
            <Link to="/" className="bg-foreground text-background focus-visible:ring-ring/50 mt-6 inline-flex min-h-11 items-center rounded-full px-6 text-sm font-medium focus-visible:ring-[3px] focus-visible:outline-hidden">
              Back to home
            </Link>
          </div>
        </div>
        <div className="bg-panel border-hairline border-t p-6 sm:p-10">
          <h2 className="text-muted-foreground text-xs font-semibold tracking-widest uppercase">Where to next</h2>
          <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {LINKS.map((l) => (
              <li key={l.to}>
                <Link to={l.to} className="bg-card hover:border-gold-text focus-visible:ring-ring/50 flex min-h-11 flex-col rounded-xl border p-4 focus-visible:ring-[3px] focus-visible:outline-hidden">
                  <span className="font-medium">{l.label} →</span>
                  <span className="text-muted-foreground mt-1 text-sm">{l.text}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
