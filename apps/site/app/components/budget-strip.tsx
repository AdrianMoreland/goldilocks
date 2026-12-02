import { useId, useMemo, useState } from "react";
import { Button } from "@goldilocks/ui/button";

import { en } from "../i18n/en";
import { suggestBasket, type BasketKind } from "../lib/basket";
import { useCart, useCartDrawer } from "../lib/cart";
import { formatEuro, formatEuroCents, formatSignedPercent, formatWeight } from "../lib/format";
import { METALS, type Metal, type StoreProduct, type TickerPrice } from "../lib/store-types";
import { ProductImage } from "./product-image";

export interface BudgetStripProps {
  products: StoreProduct[];
  spot: TickerPrice[];
  onAdded?: (message: string) => void;
}

const KINDS: BasketKind[] = ["either", "coin", "bar"];
const groupDigits = (raw: string) => {
  const digits = raw.replace(/\D/g, "").slice(0, 7);
  return digits ? Number(digits).toLocaleString("en-IE") : "";
};

/** "Not sure what to buy?": folded by default; open, it turns a metal, an amount and coins or bars into one basket. */
export function BudgetStrip({ products, spot, onAdded }: BudgetStripProps) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [metal, setMetal] = useState<Metal>("gold");
  const [amount, setAmount] = useState("5,000");
  const [kind, setKind] = useState<BasketKind>("either");
  const cart = useCart();
  const drawer = useCartDrawer();

  const budget = Number(amount.replace(/\D/g, ""));
  const basket = useMemo(() => (open ? suggestBasket(products, { metal, budget, kind }) : null), [open, products, metal, budget, kind]);

  const addAll = () => {
    if (!basket) return;
    for (const line of basket.lines) cart.add(line.product, line.quantity);
    drawer.show();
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
          {basket ? (
            <div className="bg-inverse text-inverse-foreground flex flex-col gap-4 rounded-lg p-4 sm:p-5 lg:flex-row lg:items-center">
              <div className="flex shrink-0 -space-x-3">
                {basket.lines.map((l) => (
                  <ProductImage key={l.product.id} src={l.product.imageUrl} alt="" className="bg-inverse ring-inverse size-14 rounded-full ring-2" />
                ))}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-inverse-muted text-xs font-semibold tracking-widest uppercase">{en.budget.basketTitle(formatEuro(budget))}</p>
                <p className="mt-1 font-medium">{basket.lines.map((l) => `${l.quantity} × ${l.product.name}`).join(" + ")}</p>
                <p className="text-inverse-muted mt-1 text-sm tabular-nums">
                  {en.budget.summary(formatWeight(basket.grams), en.filters.metals[metal].toLowerCase(), formatEuroCents(basket.perGram))}
                  {" · "}
                  {basket.over > 0 ? en.budget.over(formatEuro(basket.over)) : en.budget.under(formatEuro(budget - basket.total))}
                </p>
              </div>
              <div className="flex items-center gap-4">
                <p className="text-2xl font-bold tabular-nums">{formatEuro(basket.total)}</p>
                <Button type="button" onClick={addAll}>
                  {en.budget.addAll}
                </Button>
              </div>
            </div>
          ) : (
            <p className="text-muted-foreground rounded-md border border-dashed px-4 py-3 text-sm">{en.budget.nothing}</p>
          )}
        </div>
      </div>
    </section>
  );
}
