import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";

import { useInView, usePrefersReducedMotion } from "../../lib/use-in-view";

export interface Stat {
  value: number;
  decimals?: number;
  /** Small text before and after the figure, such as "€" or "+". */
  prefix?: string;
  suffix?: string;
  label: string;
  caption?: string;
}

export interface StatsBandProps {
  /** Names the section for screen readers when there is no visible title. */
  label: string;
  eyebrow?: string;
  title?: ReactNode;
  description?: ReactNode;
  stats: readonly Stat[];
  /** Count-up time in seconds. */
  duration?: number;
}

const format = (value: number, decimals = 0) => value.toLocaleString("en-IE", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
const easeOut = (t: number) => 1 - Math.pow(1 - t, 4);

/**
 * One figure that counts up once `start` is true. It writes straight to the text node so a running count never
 * re-renders React. An invisible copy of the final figure fixes the width, so nothing shifts while counting.
 */
function CountUp({ stat, start, delay, duration }: { stat: Stat; start: boolean; delay: number; duration: number }) {
  const reduce = usePrefersReducedMotion();
  const ref = useRef<HTMLSpanElement>(null);
  const final = format(stat.value, stat.decimals);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (reduce || !start) {
      el.textContent = reduce ? final : format(0, stat.decimals);
      return;
    }
    let raf = 0;
    const t0 = performance.now() + delay * 1000;
    const tick = (now: number) => {
      const t = Math.min(1, Math.max(0, (now - t0) / (duration * 1000)));
      el.textContent = format(stat.value * easeOut(t), stat.decimals);
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [start, reduce, stat.value, stat.decimals, final, delay, duration]);
  return (
    <span className="relative inline-grid tabular-nums">
      <span aria-hidden="true" className="invisible col-start-1 row-start-1">{final}</span>
      {/* Server render and no-script show the final figure; the effect resets it to 0 just before the count. */}
      <span aria-hidden="true" className="col-start-1 row-start-1" ref={ref}>{final}</span>
    </span>
  );
}

/**
 * Stats band (devl stats-band): an optional header, then a hairline ruler with tick marks that draws in from the
 * left, then a row of large figures that count up and fade in as the band scrolls into view. Props only; the page
 * supplies real figures. Motion is off for reduced motion.
 */
export function StatsBand({ label, eyebrow, title, description, stats, duration = 1.8 }: StatsBandProps) {
  const [ref, inView] = useInView<HTMLDivElement>(0.5);
  const reduce = usePrefersReducedMotion();
  const shown = inView || reduce;
  const columns = stats.length;
  return (
    <section aria-label={label} className="px-4 py-12 sm:px-6 sm:py-16 lg:px-8 xl:px-20">
      <div className="mx-auto w-full max-w-[1312px]">
        {(eyebrow || title || description) && (
          <header className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
            <div className="max-w-xl">
              {eyebrow && <p className="text-muted-foreground text-xs font-medium tracking-widest uppercase">{eyebrow}</p>}
              {title && <h2 className="mt-2 text-3xl text-balance sm:text-4xl">{title}</h2>}
            </div>
            {description && <p className="text-muted-foreground max-w-sm text-sm leading-relaxed text-pretty md:text-end">{description}</p>}
          </header>
        )}
        <div className="mt-10 sm:mt-12" ref={ref}>
          {/* The ruler: a hairline with a tick every 8 px that fades at both ends, and a taller tick at each figure. */}
          <div aria-hidden="true" className="text-foreground/15 relative h-3 transition-[clip-path] duration-[1200ms] ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:transition-none" style={{ clipPath: shown ? "inset(0 0% 0 0)" : "inset(0 100% 0 0)" }}>
            <div className="bg-border absolute inset-x-0 bottom-0 h-px" />
            <div className="absolute inset-x-0 bottom-0 h-1.5 [mask-image:linear-gradient(to_right,transparent,black_6%,black_94%,transparent)] bg-[repeating-linear-gradient(to_right,currentColor_0_1px,transparent_1px_8px)]" />
            <div className="absolute inset-0 hidden lg:grid" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
              {stats.map((s) => (
                <span key={s.label} className="relative">
                  <span className="bg-foreground/40 absolute bottom-0 left-0 h-3 w-px" />
                </span>
              ))}
            </div>
          </div>
          <dl className="grid grid-cols-2 lg:grid-cols-[repeat(var(--cols),minmax(0,1fr))]" style={{ "--cols": columns } as CSSProperties}>
            {stats.map((s, i) => (
              <div
                key={s.label}
                style={{ transitionDelay: `${150 + i * 80}ms` }}
                className={`flex flex-col py-7 pe-3 ps-4 transition-[opacity,translate] duration-[600ms] ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:transition-none sm:py-9 sm:ps-6 ${shown ? "translate-y-0 opacity-100" : "translate-y-2 opacity-0"} ${i % 2 === 1 ? "border-l" : ""} ${i % 2 === 0 && i > 0 ? "lg:border-l" : ""} ${i >= 2 ? "max-lg:border-t" : ""} ${i === 0 ? "lg:ps-0" : ""} ${i % 2 === 0 ? "max-lg:ps-0" : ""}`}
              >
                <dt className="order-2 mt-3 text-sm font-medium">{s.label}</dt>
                <dd className="font-heading order-1 flex items-baseline text-[2.5rem] leading-none font-semibold tracking-[-0.04em] sm:text-6xl lg:text-[4.25rem]">
                  <span className="sr-only">{`${s.prefix ?? ""}${format(s.value, s.decimals)}${s.suffix ?? ""}`}</span>
                  {s.prefix && <span aria-hidden="true" className="text-muted-foreground me-0.5 text-[0.55em] tracking-tight">{s.prefix}</span>}
                  <CountUp stat={s} start={inView} delay={0.15 + i * 0.12} duration={duration} />
                  {s.suffix && <span aria-hidden="true" className="text-muted-foreground ms-[0.08em] text-[0.55em] tracking-tight">{s.suffix}</span>}
                </dd>
                {s.caption && <dd className="text-muted-foreground order-3 mt-1 text-xs leading-relaxed text-pretty">{s.caption}</dd>}
              </div>
            ))}
          </dl>
          <div aria-hidden="true" className="bg-border h-px" />
        </div>
      </div>
    </section>
  );
}
