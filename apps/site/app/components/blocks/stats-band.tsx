import { useEffect, useRef, useState } from "react";

export interface Stat {
  value: number;
  /** Text before and after the figure, such as "€" or "+". */
  prefix?: string;
  suffix?: string;
  label: string;
}

/** Eases out, so a count settles rather than stops. */
const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);

/**
 * Counts from zero to `value` the first time the figure scrolls into view. Server render and reduced motion show
 * the final value, so nothing is ever wrong or missing without script.
 */
function useCountUp(value: number, duration = 1200) {
  const ref = useRef<HTMLElement>(null);
  const [shown, setShown] = useState(value);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let raf = 0;
    const io = new IntersectionObserver(([entry]) => {
      if (!entry?.isIntersecting) return;
      io.disconnect();
      const start = performance.now();
      const tick = (now: number) => {
        const t = Math.min(1, (now - start) / duration);
        setShown(Math.round(value * easeOut(t)));
        if (t < 1) raf = requestAnimationFrame(tick);
      };
      setShown(0);
      raf = requestAnimationFrame(tick);
    });
    io.observe(el);
    return () => {
      io.disconnect();
      cancelAnimationFrame(raf);
    };
  }, [value, duration]);
  return [ref, shown] as const;
}

function StatFigure({ stat }: { stat: Stat }) {
  const [ref, shown] = useCountUp(stat.value);
  return (
    <div className="flex flex-col gap-2 pt-6">
      {/* The final figure is always in the text for screen readers; the animated one is decoration. */}
      <dd ref={ref} className="font-heading order-first text-5xl leading-none tabular-nums sm:text-6xl">
        <span className="sr-only">{`${stat.prefix ?? ""}${stat.value}${stat.suffix ?? ""}`}</span>
        <span aria-hidden="true">{`${stat.prefix ?? ""}${shown}${stat.suffix ?? ""}`}</span>
      </dd>
      <dt className="text-muted-foreground text-sm">{stat.label}</dt>
    </div>
  );
}

/**
 * A band of figures standing on a hairline ruler (devl stats-band pattern): tick marks run along the top, each
 * figure counts up as it enters view. Props only; the page supplies real figures.
 */
export function StatsBand({ stats, label }: { stats: readonly Stat[]; label: string }) {
  return (
    <section aria-label={label} className="px-4 py-10 sm:px-6 sm:py-14 lg:px-8 xl:px-20">
      <div className="mx-auto max-w-[1312px]">
        {/* The ruler: a hairline with a tick every 1.5rem, longer at each figure's left edge. */}
        <div aria-hidden="true" className="border-hairline h-2 border-t [background:repeating-linear-gradient(90deg,var(--hairline)_0_1px,transparent_1px_1.5rem)_top/100%_0.375rem_no-repeat]" />
        <dl className="grid grid-cols-2 gap-x-6 gap-y-2 lg:grid-cols-4">
          {stats.map((s) => (
            <div key={s.label} className="border-hairline relative border-l pl-4 first:border-l-0 first:pl-0 max-lg:odd:border-l-0 max-lg:odd:pl-0">
              <StatFigure stat={s} />
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
