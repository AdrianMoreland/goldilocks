import { useId, useState } from "react";

import { BudgetStrip } from "../components/budget-strip";
import { QuantityStepper } from "../components/quantity-stepper";
import { RefreshPricesButton } from "../components/refresh-prices-button";
import { StoreLayout } from "../components/store-layout";
import { PRICE_NOTICE } from "../config/order-notices";
import { en } from "../i18n/en";
import { convertWeight, parseWeight, portfolioValue, WEIGHT_UNITS, type WeightUnit } from "../lib/calculators";
import { addLine, removeLine, setLineQuantity, type CartLine } from "../lib/cart";
import { useCatalog, type Catalog } from "../lib/catalog";
import { formatEuroCents } from "../lib/format";

export function meta() {
  return [{ title: en.calculators.metaTitle }];
}

const fieldClass =
  "border-input bg-background focus-visible:border-ring focus-visible:ring-ring/50 h-11 w-full min-w-0 rounded-md border px-3 text-base focus-visible:ring-[3px] focus-visible:outline-hidden";

export default function Calculators() {
  const catalog = useCatalog();
  const [notice, setNotice] = useState("");

  return (
    <StoreLayout>
      <div className="mx-auto flex max-w-3xl flex-col gap-6 px-4 py-8 sm:px-6 lg:max-w-5xl">
        <header>
          <h1 className="text-3xl leading-tight md:text-[2.5rem]">{en.calculators.title}</h1>
          <p className="text-muted-foreground mt-2 text-base">{en.calculators.intro}</p>
        </header>

        {catalog.state === "stale" && !catalog.loading && (
          <div role="status" className="bg-warning text-warning-text flex flex-wrap items-center gap-3 rounded-md border px-4 py-3 text-sm">
            <span>{en.store.stalePrices}</span>
            <RefreshPricesButton />
          </div>
        )}

        <BudgetStrip products={catalog.products} spot={catalog.spot} onAdded={setNotice} loading={catalog.loading} defaultOpen />
        <p role="status" className="sr-only">
          {notice}
        </p>
        <PortfolioSection catalog={catalog} />
        <ConverterSection />

        <p className="text-muted-foreground text-xs">{PRICE_NOTICE}</p>
      </div>
    </StoreLayout>
  );
}

/** Pick the pieces you hold; the metal in them is valued at spot. Nothing is saved or sent. */
function PortfolioSection({ catalog }: { catalog: Catalog }) {
  const id = useId();
  const [lines, setLines] = useState<CartLine[]>([]);
  const { lines: valued, total } = portfolioValue(lines, catalog.products, catalog.spot);
  const text = en.calculators.portfolio;
  // Until prices arrive the products are placeholders from the sample, whose ids need not match the live ones.
  const waiting = catalog.loading || catalog.spot.length === 0;

  return (
    <section aria-labelledby={`${id}-title`} className="bg-card flex flex-col gap-4 rounded-lg border p-4 sm:p-5">
      <div>
        <h2 id={`${id}-title`} className="text-xl">
          {text.title}
        </h2>
        <p className="text-muted-foreground mt-1 text-sm">{text.intro}</p>
      </div>

      <div className="flex flex-col gap-2">
        <label htmlFor={`${id}-add`} className="text-sm font-semibold">
          {text.add}
        </label>
        <select
          id={`${id}-add`}
          value=""
          disabled={waiting}
          className={`${fieldClass} disabled:opacity-60`}
          onChange={(e) => {
            const product = catalog.products.find((p) => p.id === e.target.value);
            if (product) setLines((current) => addLine(current, product, 1));
          }}
        >
          <option value="">{waiting ? en.ticker.loading : text.choose}</option>
          {[...catalog.products]
            .sort((a, b) => a.name.localeCompare(b.name))
            .map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
        </select>
      </div>

      {valued.length === 0 ? (
        <p className="text-muted-foreground rounded-md border border-dashed px-4 py-3 text-sm">{text.empty}</p>
      ) : (
        <ul className="divide-y border-y">
          {valued.map(({ line, value }) => (
            <li key={line.productId} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
              <span className="min-w-0 flex-1 basis-48 text-sm font-semibold">{line.name}</span>
              <QuantityStepper
                value={line.quantity}
                min={0}
                label={en.product.quantityOf(line.name)}
                removeLabel={text.remove(line.name)}
                onChange={(quantity) => setLines((current) => (quantity < 1 ? removeLine(current, line.productId) : setLineQuantity(current, line.productId, quantity)))}
              />
              <span className="ml-auto w-28 text-right text-sm font-semibold tabular-nums">{value === null ? en.none : formatEuroCents(value)}</span>
            </li>
          ))}
        </ul>
      )}

      <div aria-live="polite" className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-sm font-semibold">{text.total}</p>
        <p className="text-price-text text-2xl font-bold tabular-nums">{total === null ? en.none : formatEuroCents(total)}</p>
      </div>
      <p className="text-muted-foreground text-xs">{text.note}</p>
    </section>
  );
}

const weightFormat = new Intl.NumberFormat("en-IE", { maximumFractionDigits: 4 });

function ConverterSection() {
  const id = useId();
  const [amount, setAmount] = useState("1");
  const [from, setFrom] = useState<WeightUnit>("oz");
  const parsed = parseWeight(amount);
  const text = en.calculators.converter;

  return (
    <section aria-labelledby={`${id}-title`} className="bg-card flex flex-col gap-4 rounded-lg border p-4 sm:p-5">
      <div>
        <h2 id={`${id}-title`} className="text-xl">
          {text.title}
        </h2>
        <p className="text-muted-foreground mt-1 text-sm">{text.intro}</p>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="flex min-w-0 flex-col gap-2">
          <label htmlFor={`${id}-amount`} className="text-sm font-semibold">
            {text.amount}
          </label>
          <input id={`${id}-amount`} inputMode="decimal" autoComplete="off" maxLength={12} value={amount} onChange={(e) => setAmount(e.target.value)} className={`${fieldClass} tabular-nums`} />
        </div>
        <div className="flex min-w-0 flex-col gap-2">
          <label htmlFor={`${id}-unit`} className="text-sm font-semibold">
            {text.unit}
          </label>
          <select id={`${id}-unit`} value={from} onChange={(e) => setFrom(e.target.value as WeightUnit)} className={fieldClass}>
            {WEIGHT_UNITS.map((unit) => (
              <option key={unit} value={unit}>
                {text.units[unit]}
              </option>
            ))}
          </select>
        </div>
      </div>

      <dl aria-live="polite" className="grid gap-3 sm:grid-cols-2">
        {WEIGHT_UNITS.filter((unit) => unit !== from).map((unit) => (
          <div key={unit} className="bg-background rounded-md border px-4 py-3">
            <dt className="text-muted-foreground text-xs">{text.units[unit]}</dt>
            <dd className="text-xl font-bold tabular-nums">{parsed === null ? en.none : weightFormat.format(convertWeight(parsed, from, unit))}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
