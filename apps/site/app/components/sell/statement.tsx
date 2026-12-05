import { useEffect, useRef, useState } from "react";

import { FACTS } from "../../config/facts";
import { formatCents, formatEnteredWeight, likelyRange, type LineEstimate, type SellItem } from "../../lib/sell-estimate";
import { formatWeight } from "../../lib/format";
import type { Metal } from "../../lib/store-types";
import { focusRing } from "./controls";

export const ESTIMATE_DISCLAIMER = "This is an estimate only. The final price is set after we test and weigh your items at the branch. It depends on the spot price at that time, and the condition of an item can affect the payment.";

export const METAL_LABEL: Record<Metal, string> = { gold: "Gold", silver: "Silver", platinum: "Platinum", palladium: "Palladium" };

const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);

/** A number that rolls to its new value (ease-out, about 700 ms). Reduced motion and the server render show the value at once. */
function useRolling(target: number, duration = 700): number {
  const [shown, setShown] = useState(target);
  const from = useRef(target);
  useEffect(() => {
    if (from.current === target) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      from.current = target;
      setShown(target);
      return;
    }
    const start = performance.now();
    const a = from.current;
    let raf = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const v = a + (target - a) * easeOut(t);
      from.current = v;
      setShown(v);
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, duration]);
  return Math.round(shown);
}

const whole = new Intl.NumberFormat("en-IE", { maximumFractionDigits: 0 });

/** The big serif total: gold euro sign, whole euro, small cents. The final amount is in the text for screen readers. */
function Total({ cents, label }: { cents: number; label: string }) {
  const rolling = useRolling(cents);
  return (
    <p className="font-heading mt-2 leading-none tabular-nums" style={{ fontSize: "clamp(46px, 8vw, 76px)" }}>
      <span className="sr-only">{label}</span>
      <span aria-hidden="true">
        <span className="text-gold-text">€</span>
        {whole.format(Math.floor(rolling / 100))}
        <span className="text-muted-foreground text-[0.4em]">.{String(rolling % 100).padStart(2, "0")}</span>
      </span>
    </p>
  );
}

export interface StatementLine {
  item: SellItem;
  estimate: LineEstimate;
}

/** The name and the detail line of an item: "12 g, jewellery or scrap · 917 fine". */
export function describe(item: SellItem): { name: string; detail: string } {
  if (item.kind === "jewellery") {
    const ct = item.fineness === 875 ? 21 : item.fineness === 917 ? 22 : 24;
    return { name: `${ct}ct gold jewellery`, detail: `${formatEnteredWeight(item.weight, item.unit)}, jewellery or scrap · ${item.fineness} fine` };
  }
  if (item.kind === "custom") return { name: `${METAL_LABEL[item.metal]} by weight`, detail: formatEnteredWeight(item.weight, item.unit) };
  const p = item.product;
  return { name: p.name, detail: `${formatWeight(p.weightGrams)}, ${p.type}${p.fineness ? ` · ${p.fineness} fine` : ""}` };
}

const COLOUR: Record<Metal, string> = { gold: "var(--metal-gold)", silver: "var(--metal-silver)", platinum: "var(--metal-platinum)", palladium: "var(--metal-palladium)" };

/** The statement panel: the rolling total, the likely range, the split by metal and the printed lines. */
export function Statement({
  lines,
  totalCents,
  hasTotal,
  hasUnpriced,
  loading,
  melt,
  split,
  justAddedId,
  onRemove,
  onClear,
  onBook,
  bookDisabled,
}: {
  lines: readonly StatementLine[];
  totalCents: number;
  hasTotal: boolean;
  hasUnpriced: boolean;
  loading: boolean;
  melt: { cents: number; complete: boolean };
  split: readonly { metal: Metal; cents: number }[];
  justAddedId: string | null;
  onRemove: (id: string) => void;
  onClear: () => void;
  onBook: () => void;
  bookDisabled: boolean;
}) {
  const phone = FACTS.phone.value;
  const whatsapp = FACTS.whatsapp.value;
  const range = hasTotal ? likelyRange(totalCents) : null;
  const splitTotal = split.reduce((s, m) => s + m.cents, 0);
  const action = `${focusRing} border-hairline bg-card hover:bg-accent inline-flex min-h-11 items-center justify-center rounded-xl border px-2 text-sm font-medium transition-colors`;
  return (
    <section aria-labelledby="statement-label" className="bg-panel border-hairline rounded-[18px] border p-5 sm:p-6">
      <p id="statement-label" className="text-muted-foreground text-xs font-semibold tracking-widest uppercase">
        Your estimate today
      </p>
      {loading ? (
        <p role="status" className="font-heading text-muted-foreground mt-2 text-3xl">
          Loading
        </p>
      ) : (
        <div aria-live="polite" aria-atomic="true">
          {lines.length > 0 && !hasTotal ? <p className="font-heading mt-2 text-4xl leading-tight">Price on request</p> : <Total cents={totalCents} label={formatCents(totalCents)} />}
        </div>
      )}
      <p className="text-muted-foreground mt-3 min-h-5 text-sm tabular-nums">
        {range && !loading ? (
          <>
            Likely {formatCents(range.low)} to {formatCents(range.high)}
            {melt.cents > 0 && <> · melt value {formatCents(melt.cents)}{!melt.complete && " (part)"}</>}
          </>
        ) : null}
      </p>

      {split.length > 0 && !loading && (
        <div className="mt-4">
          <div role="img" aria-label={`Split by metal: ${split.map((s) => `${METAL_LABEL[s.metal]} ${Math.round((s.cents / splitTotal) * 100)}%`).join(", ")}`} className="flex h-2 gap-0.5 overflow-hidden rounded-full">
            {split.map((s) => (
              <span key={s.metal} style={{ width: `${(s.cents / splitTotal) * 100}%`, background: COLOUR[s.metal] }} className="transition-[width] duration-500 motion-reduce:transition-none" />
            ))}
          </div>
          <ul className="text-muted-foreground mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs">
            {split.map((s) => (
              <li key={s.metal} className="flex items-center gap-1.5">
                <span aria-hidden="true" className="size-2 rounded-full" style={{ background: COLOUR[s.metal] }} />
                {METAL_LABEL[s.metal]} <span className="tabular-nums">{Math.round((s.cents / splitTotal) * 100)}%</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="mt-5">
        {lines.length === 0 ? (
          <div className="border-hairline rounded-xl border border-dashed px-4 py-6 text-center">
            <p className="font-medium">Nothing added yet</p>
            <p className="text-muted-foreground mt-1 text-sm">Choose a metal and add an item. Each line is priced as you add it.</p>
          </div>
        ) : (
          <ol aria-label="Items in your estimate">
            {lines.map(({ item, estimate }) => {
              const { name, detail } = describe(item);
              return (
                <li key={item.id} className={`border-hairline flex items-start gap-3 border-b border-dashed py-3 last:border-b-0 ${item.id === justAddedId ? "sell-print" : ""}`}>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                      <p className="font-medium">
                        {name} <span className="text-muted-foreground tabular-nums">× {item.quantity}</span>
                      </p>
                      <p className="font-semibold tabular-nums">{estimate.cents === null ? <span className="text-muted-foreground text-sm font-normal">Price on request</span> : formatCents(estimate.cents)}</p>
                    </div>
                    <p className="text-muted-foreground text-xs">{detail}</p>
                  </div>
                  <button type="button" onClick={() => onRemove(item.id)} aria-label={`Remove ${name}`} className={`${focusRing} text-muted-foreground hover:text-foreground -my-1 -mr-2 flex size-11 shrink-0 items-center justify-center rounded-full`}>
                    <span aria-hidden="true">✕</span>
                  </button>
                </li>
              );
            })}
          </ol>
        )}
        {!loading && hasUnpriced && hasTotal && <p className="text-muted-foreground mt-2 text-sm">The total leaves out items marked price on request. We price those at the branch.</p>}
      </div>

      <p className="text-muted-foreground mt-4 text-xs leading-5">
        <strong className="text-foreground">Estimate only.</strong> {ESTIMATE_DISCLAIMER.replace("This is an estimate only. ", "")}
      </p>
      <button type="button" onClick={onBook} disabled={bookDisabled} className={`${focusRing} bg-gold text-primary-foreground mt-4 min-h-12 w-full rounded-xl px-4 text-base font-semibold transition-opacity hover:opacity-90 disabled:opacity-45`}>
        Book a visit with this estimate
      </button>
      <div className="mt-3 grid grid-cols-3 gap-2">
        <a href={`tel:${phone.tel}`} className={action}>
          Call
          <span className="sr-only"> {phone.display}</span>
        </a>
        <a href={whatsapp.href} className={action}>
          WhatsApp
        </a>
        <button type="button" onClick={onClear} disabled={lines.length === 0} className={`${action} disabled:opacity-45`}>
          Clear
        </button>
      </div>
    </section>
  );
}
