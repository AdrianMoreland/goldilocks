import { useId, useMemo, useState } from "react";
import { Button } from "@goldilocks/ui/button";

import { en } from "../i18n/en";
import { BASKET_STRATEGIES, suggestBasket, type Basket, type BasketKind, type BasketStrategy } from "../lib/basket";
import { useCart } from "../lib/cart";
import { formatEuro, formatEuroCents, formatSignedPercent, formatWeight } from "../lib/format";
import { METALS, type Metal, type StoreProduct, type TickerPrice } from "../lib/store-types";
import { ProductImage } from "./product-image";

export interface BudgetStripProps {
  products: StoreProduct[];
  spot: TickerPrice[];
  onAdded?: (message: string) => void;
  /** The calculators page shows the suggestions straight away. */
  defaultOpen?: boolean;
  /** Prices have not arrived yet, so "nothing fits" would be wrong. */
  loading?: boolean;
}

const KINDS: BasketKind[] = ["either", "coin", "bar"];
const groupDigits = (raw: string) => {
  const digits = raw.replace(/\D/g, "").slice(0, 7);
  return digits ? Number(digits).toLocaleString("en-IE") : "";
};

/** "Not sure what to buy?": folded by default; open, it turns a metal, an amount and coins or bars into one basket. */
export function BudgetStrip({ products, spot, onAdded, defaultOpen = false, loading = false }: BudgetStripProps) {
  const id = useId();
  const [open, setOpen] = useState(defaultOpen);
  const [metal, setMetal] = useState<Metal>("gold");
  const [amount, setAmount] = useState("5,000");
  const [kind, setKind] = useState<BasketKind>("either");
  const cart = useCart();

  const budget = Number(amount.replace(/\D/g, ""));
  const baskets = useMemo(
    () => (open ? BASKET_STRATEGIES.map((strategy) => ({ strategy, basket: suggestBasket(products, { metal, budget, kind, strategy }) })) : []),
    [open, products, metal, budget, kind],
  );
  const any = baskets.some((b) => b.basket !== null);

  const addAll = (basket: Basket) => {
    for (const line of basket.lines) cart.add(line.product, line.quantity);
    onAdded?.(en.budget.added);
  };

  return (
    <section aria-labelledby={`${id}-title`} className="bg-card overflow-hidden rounded-lg border">
      <h2 id={`${id}-title`} className="m-0 text-base">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={`${id}-panel`}
          onClick={() => setOpen((o) => !o)}
          className="hover:bg-muted/40 focus-visible:ring-ring/50 flex w-full items-center gap-3 px-4 py-3 text-left focus-visible:ring-[3px] focus-visible:outline-hidden focus-visible:ring-inset sm:px-5"
        >
          <span aria-hidden="true" className="border-gold text-gold-text flex size-8 shrink-0 items-center justify-center rounded-full border font-sans text-sm font-semibold">
            €
          </span>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="font-heading text-[1.0625rem] leading-snug">{en.budget.title}</span>
            <span className="text-muted-foreground font-sans text-xs font-normal tracking-normal">{en.budget.hint}</span>
          </span>
          <span className="text-gold-text hidden font-sans text-sm font-medium tracking-normal sm:inline">{open ? en.budget.close : en.budget.open}</span>
          <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className={`text-gold-text shrink-0 transition-transform ${open ? "rotate-180" : ""}`}>
            <path d="m6 9 6 6 6-6" />
          </svg>
        </button>
      </h2>

      <div id={`${id}-panel`} hidden={!open} className="border-t px-4 pt-4 pb-5 sm:px-5">
        <fieldset>
          <legend className="mb-2 text-sm font-semibold">{en.budget.metal}</legend>
          <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
            {METALS.map((m) => {
              const price = spot.find((s) => s.metal === m);
              const checked = metal === m;
              return (
                <label key={m} className={`has-[:focus-visible]:ring-ring/50 flex cursor-pointer flex-col rounded-md border px-3 py-2.5 transition-colors has-[:focus-visible]:ring-[3px] ${checked ? "border-gold bg-secondary ring-gold ring-1" : "hover:border-gold/60"}`}>
                  <input type="radio" name={`${id}-metal`} value={m} checked={checked} onChange={() => setMetal(m)} className="sr-only" />
                  <span className="font-heading text-lg">{en.filters.metals[m]}</span>
                  {price && <span className="text-muted-foreground text-xs tabular-nums">{en.budget.perOz(m === "silver" ? formatEuroCents(price.price) : formatEuro(price.price), formatSignedPercent(price.changePercent))}</span>}
                </label>
              );
            })}
          </div>
        </fieldset>

        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <div className="flex flex-col gap-2">
            <label htmlFor={`${id}-amount`} className="text-sm font-semibold">
              {en.budget.amount}
            </label>
            <div className="border-input bg-background focus-within:border-ring focus-within:ring-ring/50 flex h-11 items-center rounded-md border px-3 focus-within:ring-[3px]">
              <span aria-hidden="true" className="text-muted-foreground mr-2 text-lg">
                €
              </span>
              <input id={`${id}-amount`} inputMode="numeric" autoComplete="off" value={amount} onChange={(e) => setAmount(groupDigits(e.target.value))} aria-describedby={`${id}-amount-hint`} className="w-full bg-transparent text-lg font-semibold tabular-nums outline-hidden" />
            </div>
            <p id={`${id}-amount-hint`} className="text-muted-foreground text-xs">
              {en.budget.amountHint}
            </p>
          </div>
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 text-sm font-semibold">{en.budget.kind}</legend>
            <div className="flex h-11 overflow-hidden rounded-md border">
              {KINDS.map((k) => (
                <label key={k} className={`has-[:focus-visible]:ring-ring/50 flex flex-1 cursor-pointer items-center justify-center border-r text-sm font-medium last:border-r-0 has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-inset ${kind === k ? "bg-primary text-primary-foreground" : "hover:bg-muted/50"}`}>
                  <input type="radio" name={`${id}-kind`} value={k} checked={kind === k} onChange={() => setKind(k)} className="sr-only" />
                  {en.budget.kinds[k]}
                </label>
              ))}
            </div>
          </fieldset>
        </div>

        <div className="mt-5" aria-live="polite">
          {any ? (
            <ul className="grid gap-3 lg:grid-cols-3" aria-label={en.budget.basketTitle(formatEuro(budget))}>
              {baskets.map(({ strategy, basket }, index) => (
                <BasketCard key={strategy} strategy={strategy} basket={basket} metal={metal} budget={budget} lead={index === 0} onAdd={addAll} />
              ))}
            </ul>
          ) : (
            <p className="text-muted-foreground rounded-md border border-dashed px-4 py-3 text-sm">{loading ? en.ticker.loading : en.budget.nothing}</p>
          )}
        </div>
      </div>
    </section>
  );
}

/** One suggested basket: what it favours, what is in it, its total and one button to add it all. */
function BasketCard({ strategy, basket, metal, budget, lead, onAdd }: { strategy: BasketStrategy; basket: Basket | null; metal: Metal; budget: number; lead: boolean; onAdd: (basket: Basket) => void }) {
  const copy = en.budget.strategies[strategy];
  return (
    <li className={`flex flex-col gap-3 rounded-lg border p-4 ${lead ? "border-gold bg-secondary" : "bg-background"}`}>
      <span className={`w-fit rounded-sm px-2 py-0.5 text-xs font-semibold ${lead ? "bg-primary text-primary-foreground" : "bg-secondary"}`}>{copy.title}</span>
      {basket ? (
        <>
          <div className="flex -space-x-2.5">
            {basket.lines.map((l) => (
              <ProductImage key={l.product.id} src={l.product.imageUrl} alt="" className="bg-card ring-card size-11 rounded-full ring-2" />
            ))}
          </div>
          <p className="text-sm leading-snug font-semibold">{basket.lines.map((l) => `${l.quantity} × ${l.product.name}`).join(" + ")}</p>
          <p className="text-muted-foreground -mt-1.5 text-xs tabular-nums">
            {formatWeight(basket.grams)} {en.filters.metals[metal].toLowerCase()} · {copy.note(formatEuroCents(basket.perGram))}
            {" · "}
            {basket.over > 0 ? en.budget.over(formatEuro(basket.over)) : en.budget.under(formatEuro(Math.max(0, budget - basket.total)))}
          </p>
          <div className="mt-auto flex items-center justify-between gap-3 pt-1">
            <p className="text-price-text text-2xl font-bold tabular-nums">{formatEuro(basket.total)}</p>
            <Button type="button" size="sm" variant={lead ? "default" : "outline"} onClick={() => onAdd(basket)} aria-label={en.budget.addBasket(copy.title)}>
              {en.budget.addShort}
            </Button>
          </div>
        </>
      ) : (
        <p className="text-muted-foreground text-sm">{en.budget.nothingFor}</p>
      )}
    </li>
  );
}
