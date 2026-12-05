import { useRef } from "react";

import { GRAMS_PER_TROY_OUNCE, type WeightUnit } from "../../lib/sell-estimate";

export const focusRing = "focus-visible:ring-ring/50 focus-visible:ring-[3px] focus-visible:outline-hidden";

/** Reads a typed weight: comma or point as the decimal mark. NaN for anything else. */
export const parseWeight = (text: string): number => (text.trim() === "" ? Number.NaN : Number(text.trim().replace(",", ".")));

/**
 * A segmented control with a sliding pill. The pill is placed by percentage of the track (index x 100 / n), never by
 * measuring a button, so it cannot land in the wrong place after a font load or a resize.
 */
export function Segmented<T extends string>({ options, value, onChange, label }: { options: readonly { value: T; label: string }[]; value: T; onChange: (v: T) => void; label: string }) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const n = options.length;
  const index = Math.max(0, options.findIndex((o) => o.value === value));
  const move = (to: number) => {
    const next = (to + n) % n;
    onChange(options[next]!.value);
    refs.current[next]?.focus();
  };
  return (
    <div role="radiogroup" aria-label={label} className="border-hairline bg-panel rounded-xl border p-1">
      <div className="relative grid" style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}>
        <span aria-hidden="true" className="sell-pill bg-card absolute top-0 bottom-0 rounded-lg shadow-sm ring-1 ring-black/5 dark:ring-white/10" style={{ width: `${100 / n}%`, left: `${(index * 100) / n}%` }} />
        {options.map((o, i) => (
          <button
            key={o.value}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="radio"
            aria-checked={i === index}
            tabIndex={i === index ? 0 : -1}
            onClick={() => onChange(o.value)}
            onKeyDown={(e) => {
              if (e.key === "ArrowRight" || e.key === "ArrowDown") {
                e.preventDefault();
                move(i + 1);
              } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
                e.preventDefault();
                move(i - 1);
              }
            }}
            className={`${focusRing} relative min-h-11 rounded-lg px-2 text-sm font-medium transition-colors ${i === index ? "text-foreground" : "text-muted-foreground hover:text-foreground"}`}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

/** A pill chip. The selected one takes the ink background. */
export function Chip({ selected, onClick, children, className = "" }: { selected: boolean; onClick: () => void; children: React.ReactNode; className?: string }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={`${focusRing} inline-flex min-h-11 items-center gap-1.5 rounded-full border px-4 text-sm font-medium transition-colors ${selected ? "bg-inverse text-inverse-foreground border-transparent" : "border-hairline bg-card hover:border-gold hover:text-gold-text"} ${className}`}
    >
      {children}
    </button>
  );
}

/** A numbered step heading: a small gold-soft circle and the question. */
export function StepTitle({ n, children, id }: { n: number; children: React.ReactNode; id?: string }) {
  return (
    <h3 id={id} className="flex items-center gap-2.5 text-sm">
      <span aria-hidden="true" className="bg-gold-soft text-gold-text border-gold/30 flex size-6 shrink-0 items-center justify-center rounded-full border text-xs font-semibold tabular-nums">
        {n}
      </span>
      {children}
    </h3>
  );
}

/** Minus, the number and plus, in 44 px targets. */
export function Stepper({ value, onChange, label, min = 1, max = 999 }: { value: number; onChange: (n: number) => void; label: string; min?: number; max?: number }) {
  const btn = `${focusRing} hover:bg-accent flex size-11 items-center justify-center text-xl leading-none transition-colors disabled:opacity-35 disabled:hover:bg-transparent`;
  return (
    <div role="group" aria-label={label} className="border-hairline bg-card inline-flex items-center rounded-full border">
      <button type="button" className={`${btn} rounded-l-full`} onClick={() => onChange(Math.max(min, value - 1))} disabled={value <= min} aria-label="One fewer">
        <span aria-hidden="true">−</span>
      </button>
      <output aria-live="polite" className="min-w-10 text-center text-base font-semibold tabular-nums">
        {value}
      </output>
      <button type="button" className={`${btn} rounded-r-full`} onClick={() => onChange(Math.min(max, value + 1))} disabled={value >= max} aria-label="One more">
        <span aria-hidden="true">+</span>
      </button>
    </div>
  );
}

const SLIDER: Record<WeightUnit, { max: number; step: number }> = { g: { max: 100, step: 0.5 }, oz: { max: 4, step: 0.05 } };
const THUMB = 16;

const trim = (n: number) => String(Number(n.toFixed(3)));

/** Switching unit keeps the same weight: 31.1 g becomes 1 oz. */
export const convertWeightText = (text: string, from: WeightUnit, to: WeightUnit): string => {
  const v = parseWeight(text);
  if (!(v > 0) || from === to) return text;
  return trim(to === "oz" ? v / GRAMS_PER_TROY_OUNCE : v * GRAMS_PER_TROY_OUNCE);
};

/**
 * The weight field: a large typed number beside a g / oz switch, with a range slider underneath whose value bubble
 * rides over the thumb. Typing and sliding edit the same text.
 */
export function WeightControl({ id, text, onText, unit, onUnit, error, onEnter }: { id: string; text: string; onText: (t: string) => void; unit: WeightUnit; onUnit: (u: WeightUnit) => void; error: string; onEnter: () => void }) {
  const { max, step } = SLIDER[unit];
  const parsed = parseWeight(text);
  const shown = Number.isFinite(parsed) && parsed > 0 ? Math.min(max, parsed) : 0;
  const pct = (shown / max) * 100;
  return (
    <div>
      <div className="flex items-stretch gap-3">
        <input
          id={id}
          inputMode="decimal"
          autoComplete="off"
          placeholder="0"
          value={text}
          onChange={(e) => onText(e.target.value.replace(/[^\d.,]/g, ""))}
          onKeyDown={(e) => e.key === "Enter" && onEnter()}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : `${id}-hint`}
          className={`${focusRing} bg-card border-hairline h-14 min-w-0 flex-1 rounded-xl border px-4 text-[22px] font-semibold tabular-nums aria-invalid:border-destructive`}
        />
        <div className="w-28 shrink-0 self-center">
          <Segmented<WeightUnit>
            label="Weight unit"
            value={unit}
            onChange={(u) => {
              onText(convertWeightText(text, unit, u));
              onUnit(u);
            }}
            options={[
              { value: "g", label: "g" },
              { value: "oz", label: "oz" },
            ]}
          />
        </div>
      </div>
      <div className="relative mt-3 pt-7">
        {shown > 0 && (
          <span aria-hidden="true" className="bg-inverse text-inverse-foreground pointer-events-none absolute top-0 -translate-x-1/2 rounded-md px-2 py-0.5 text-xs font-semibold whitespace-nowrap tabular-nums" style={{ left: `calc(${pct}% + ${(0.5 - pct / 100) * THUMB}px)` }}>
            {trim(shown)} {unit}
          </span>
        )}
        <input type="range" aria-label={`Weight slider, ${unit}`} className="sell-range block" min={0} max={max} step={step} value={shown} onChange={(e) => onText(trim(Number(e.target.value)) === "0" ? "" : trim(Number(e.target.value)))} />
      </div>
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-destructive mt-1 text-sm">
          {error}
        </p>
      ) : (
        <p id={`${id}-hint`} className="text-muted-foreground mt-1 text-sm">
          No scales? A plain wedding band is 3 to 6 g, a chain 5 to 20 g.
        </p>
      )}
    </div>
  );
}
