import { useId, useMemo, useState } from "react";
import { Link } from "react-router";
import { Button } from "@goldilocks/ui/button";

import { FACTS } from "../config/facts";
import { useCatalog } from "../lib/catalog";
import { estimate, formatCents, weightToMilligrams, type BuybackRates, type EstimateProduct, type SellItem, type WeightUnit } from "../lib/sell-estimate";
import { formatWeight } from "../lib/format";
import { METALS, type Metal, type ProductType } from "../lib/store-types";
import { QuantityStepper } from "./quantity-stepper";

const METAL_LABEL: Record<Metal, string> = { gold: "Gold", silver: "Silver", platinum: "Platinum", palladium: "Palladium" };
const TYPE_LABEL: Record<ProductType, string> = { bar: "Bar", coin: "Coin" };

export const ESTIMATE_DISCLAIMER = "This is an estimate only. The final price is set after we test and weigh your items at the branch. It depends on the spot price at that time, and the condition of an item can affect the payment.";

const field = "bg-background border-input focus-visible:ring-ring/50 h-9 w-full rounded-md border px-3 text-sm focus-visible:ring-[3px] focus-visible:outline-hidden";
const labelClass = "text-sm font-medium";

let counter = 0;
const nextId = () => `line-${++counter}`;

/** The line-item list: a row per item with its name, quantity, estimate and a remove button. */
function LineItem({ item, cents, onQuantity, onRemove, loading }: { item: SellItem; cents: number | null; onQuantity: (n: number) => void; onRemove: () => void; loading: boolean }) {
  const name = item.kind === "product" ? item.product.name : `${METAL_LABEL[item.metal]} ${TYPE_LABEL[item.type].toLowerCase()}, ${item.weight} ${item.unit}`;
  const detail = item.kind === "product" ? `${METAL_LABEL[item.product.metal]} ${TYPE_LABEL[item.product.type].toLowerCase()}, ${formatWeight(item.product.weightGrams)}` : "Entered by weight";
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
      <div className="min-w-0 flex-1 basis-48">
        <p className="font-medium">{name}</p>
        <p className="text-muted-foreground text-xs">{detail}</p>
      </div>
      <QuantityStepper value={item.quantity} onChange={onQuantity} min={1} max={999} label={`Quantity of ${name}`} size="sm" />
      <p className="min-w-28 text-right text-sm font-semibold tabular-nums" aria-live="polite">
        {loading ? <span className="text-muted-foreground font-normal">Loading</span> : cents === null ? <span className="text-muted-foreground font-normal">Price on request</span> : formatCents(cents)}
      </p>
      <Button type="button" variant="ghost" size="sm" onClick={onRemove} aria-label={`Remove ${name}`}>
        Remove
      </Button>
    </li>
  );
}

/** Sell estimator: pick catalogue products or enter metal, type and weight, and see an estimated buyback total. */
export function SellEstimator() {
  const catalog = useCatalog();
  const uid = useId();
  const [items, setItems] = useState<SellItem[]>([]);
  const [mode, setMode] = useState<"product" | "weight">("product");

  // Picker state
  const [productId, setProductId] = useState("");
  const [productQty, setProductQty] = useState(1);
  const [metal, setMetal] = useState<Metal>("gold");
  const [type, setType] = useState<ProductType>("bar");
  const [weightText, setWeightText] = useState("");
  const [unit, setUnit] = useState<WeightUnit>("g");
  const [weightQty, setWeightQty] = useState(1);
  const [weightError, setWeightError] = useState("");

  const loading = !!catalog.loading;
  const hasData = catalog.products.length > 0 || catalog.spot.length > 0;
  const failed = !loading && !hasData;

  const products: EstimateProduct[] = useMemo(
    () => catalog.products.map((p) => ({ id: p.id, name: p.name, metal: p.metal, type: p.type, weightGrams: p.weightGrams, buybackPrice: p.buybackPrice ?? null })),
    [catalog.products],
  );
  const rates: BuybackRates = useMemo(() => Object.fromEntries(catalog.spot.map((s) => [s.metal, s.buybackPerGram ?? null])), [catalog.spot]);
  // A line keeps the product as it was picked; its price is read fresh from the catalogue, so a refresh updates it.
  const live: SellItem[] = items.map((i) => (i.kind === "product" ? { ...i, product: products.find((p) => p.id === i.product.id) ?? i.product } : i));
  const result = estimate(live, loading ? {} : rates);

  const addProduct = () => {
    const product = products.find((p) => p.id === productId);
    if (!product) return;
    setItems((cur) => {
      const existing = cur.find((i) => i.kind === "product" && i.product.id === product.id);
      if (existing) return cur.map((i) => (i === existing ? { ...i, quantity: Math.min(999, i.quantity + productQty) } : i));
      return [...cur, { id: nextId(), kind: "product", product, quantity: productQty }];
    });
    setProductQty(1);
  };

  const addWeight = () => {
    const weight = Number(weightText.replace(",", "."));
    if (weightToMilligrams(weight, unit) <= 0) {
      setWeightError("Enter a weight greater than zero.");
      return;
    }
    setWeightError("");
    setItems((cur) => [...cur, { id: nextId(), kind: "custom", metal, type, weight, unit, quantity: weightQty }]);
    setWeightText("");
    setWeightQty(1);
  };

  const phone = FACTS.phone.value;
  const whatsapp = FACTS.whatsapp.value;
  const byMetal = METALS.map((m) => ({ metal: m, items: products.filter((p) => p.metal === m) })).filter((g) => g.items.length > 0);

  return (
    <section aria-labelledby={`${uid}-h`} className="bg-card rounded-lg border p-5 sm:p-6">
      <h2 id={`${uid}-h`} className="text-2xl sm:text-3xl">
        Estimate what we would pay
      </h2>
      <p className="text-muted-foreground mt-2 max-w-2xl text-sm leading-6">Add your items to see a rough buyback total at today&apos;s prices. It takes a minute and nothing is sent to us.</p>

      {loading && (
        <p role="status" className="bg-muted mt-4 rounded-md px-3 py-2 text-sm">
          Loading today&apos;s prices.
        </p>
      )}
      {failed && (
        <p role="alert" className="bg-warning text-warning-text mt-4 rounded-md px-3 py-2 text-sm">
          We could not load prices just now, so we cannot show an estimate. Call us on {phone.display} for a price.
        </p>
      )}
      {!loading && !failed && catalog.state === "stale" && (
        <p role="status" className="bg-warning text-warning-text mt-4 rounded-md px-3 py-2 text-sm">
          Prices are delayed, so this estimate may be out of date. Call us for a live price.
        </p>
      )}

      <div role="tablist" aria-label="How to add an item" className="mt-5 inline-flex rounded-md border p-0.5">
        {(
          [
            ["product", "Pick a product"],
            ["weight", "Enter a weight"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            id={`${uid}-tab-${id}`}
            aria-selected={mode === id}
            aria-controls={`${uid}-panel-${id}`}
            onClick={() => setMode(id)}
            className={`focus-visible:ring-ring/50 rounded px-3 py-1.5 text-sm font-medium focus-visible:ring-[3px] focus-visible:outline-hidden ${mode === id ? "bg-inverse text-inverse-foreground" : "text-muted-foreground hover:text-foreground"}`}
          >
            {label}
          </button>
        ))}
      </div>

      {mode === "product" ? (
        <div role="tabpanel" id={`${uid}-panel-product`} aria-labelledby={`${uid}-tab-product`} className="mt-4 grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:items-end">
          <div className="flex flex-col gap-1.5">
            <label htmlFor={`${uid}-product`} className={labelClass}>
              Product
            </label>
            <select id={`${uid}-product`} className={field} value={productId} onChange={(e) => setProductId(e.target.value)} disabled={loading || failed}>
              <option value="">Choose a product</option>
              {byMetal.map((g) => (
                <optgroup key={g.metal} label={METAL_LABEL[g.metal]}>
                  {g.items.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-1.5">
            <span className={labelClass}>Quantity</span>
            <QuantityStepper value={productQty} onChange={setProductQty} min={1} max={999} label="Quantity to add" />
          </div>
          <Button type="button" onClick={addProduct} disabled={!productId}>
            Add item
          </Button>
        </div>
      ) : (
        <div role="tabpanel" id={`${uid}-panel-weight`} aria-labelledby={`${uid}-tab-weight`} className="mt-4">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-[repeat(4,minmax(0,1fr))_auto] lg:items-start">
            <div className="flex flex-col gap-1.5">
              <label htmlFor={`${uid}-metal`} className={labelClass}>
                Metal
              </label>
              <select id={`${uid}-metal`} className={field} value={metal} onChange={(e) => setMetal(e.target.value as Metal)}>
                {METALS.map((m) => (
                  <option key={m} value={m}>
                    {METAL_LABEL[m]}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor={`${uid}-type`} className={labelClass}>
                Type
              </label>
              <select id={`${uid}-type`} className={field} value={type} onChange={(e) => setType(e.target.value as ProductType)}>
                <option value="bar">Bar</option>
                <option value="coin">Coin</option>
              </select>
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor={`${uid}-weight`} className={labelClass}>
                Weight of one item
              </label>
              <div className="flex gap-2">
                <input
                  id={`${uid}-weight`}
                  inputMode="decimal"
                  autoComplete="off"
                  className={field}
                  value={weightText}
                  onChange={(e) => setWeightText(e.target.value.replace(/[^\d.,]/g, ""))}
                  onKeyDown={(e) => e.key === "Enter" && addWeight()}
                  aria-invalid={weightError ? true : undefined}
                  aria-describedby={weightError ? `${uid}-weight-error` : undefined}
                  placeholder="31.1"
                />
                <select aria-label="Weight unit" className={`${field} w-28`} value={unit} onChange={(e) => setUnit(e.target.value as WeightUnit)}>
                  <option value="g">grams</option>
                  <option value="oz">troy oz</option>
                </select>
              </div>
            </div>
            <div className="flex flex-col gap-1.5">
              <span className={labelClass}>Quantity</span>
              <QuantityStepper value={weightQty} onChange={setWeightQty} min={1} max={999} label="Quantity to add" />
            </div>
            <Button type="button" onClick={addWeight} className="lg:mt-[1.625rem]" disabled={loading || failed}>
              Add item
            </Button>
          </div>
          {weightError && (
            <p id={`${uid}-weight-error`} role="alert" className="text-destructive mt-2 text-sm">
              {weightError}
            </p>
          )}
        </div>
      )}

      <div className="mt-6 border-t pt-4">
        <h3 className="text-lg">Your items</h3>
        {items.length === 0 ? (
          <p className="text-muted-foreground mt-2 text-sm">Nothing added yet. Pick a product or enter a weight above to see an estimate.</p>
        ) : (
          <ul className="divide-border mt-1 divide-y">
            {live.map((item, i) => (
              <LineItem
                key={item.id}
                item={item}
                cents={result.lines[i]!.cents}
                loading={loading}
                onQuantity={(n) => setItems((cur) => cur.map((c) => (c.id === item.id ? { ...c, quantity: n } : c)))}
                onRemove={() => setItems((cur) => cur.filter((c) => c.id !== item.id))}
              />
            ))}
          </ul>
        )}

        {items.length > 0 && (
          <div className="bg-muted mt-4 rounded-md p-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p className="font-medium">Estimated total</p>
              <p className="text-2xl font-semibold tabular-nums" aria-live="polite">
                {loading ? "Loading" : result.hasTotal ? formatCents(result.totalCents) : "Price on request"}
              </p>
            </div>
            {!loading && result.hasUnpriced && result.hasTotal && <p className="text-muted-foreground mt-1 text-sm">The total leaves out items marked price on request. We will price those at the branch.</p>}
            <button type="button" onClick={() => setItems([])} className="text-gold-text mt-2 text-sm underline underline-offset-4">
              Clear all items
            </button>
          </div>
        )}
      </div>

      <p className="mt-4 text-sm leading-6">
        <strong>Estimate only.</strong> {ESTIMATE_DISCLAIMER.replace("This is an estimate only. ", "")}
      </p>

      <div className="mt-5 flex flex-wrap items-center gap-3">
        <Button asChild>
          <Link to="/locations/">Visit a branch</Link>
        </Button>
        <Button asChild variant="outline">
          <a href={`tel:${phone.tel}`}>Call {phone.display}</a>
        </Button>
        <Button asChild variant="outline">
          <a href={whatsapp.href}>WhatsApp</a>
        </Button>
      </div>
    </section>
  );
}
