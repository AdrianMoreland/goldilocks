import { useEffect, useId, useMemo, useRef, useState } from "react";

import { FACTS } from "../config/facts";
import { SELL_GOLD } from "../content/sell-gold";
import { useCatalog } from "../lib/catalog";
import { formatWeight } from "../lib/format";
import { generateReference } from "../lib/reference";
import {
  estimate,
  formatCents,
  formatEnteredWeight,
  estimateLine,
  GRAMS_PER_TROY_OUNCE,
  hasPricedData,
  JEWELLERY_PURITIES,
  meltValue,
  parseItems,
  serializeItems,
  splitByMetal,
  weightToMilligrams,
  type BuybackRates,
  type EstimateProduct,
  type JewelleryFineness,
  type SellItem,
  type WeightUnit,
} from "../lib/sell-estimate";
import { METALS, type Metal } from "../lib/store-types";
import "./sell/sell.css";
import { Chip, focusRing, Segmented, Stepper, StepTitle, WeightControl, parseWeight } from "./sell/controls";
import { SpotStrip } from "./sell/spot-strip";
import { ESTIMATE_DISCLAIMER, METAL_LABEL, Statement } from "./sell/statement";
import { VisitPass } from "./sell/visit-pass";

export { ESTIMATE_DISCLAIMER };

type Kind = "jewellery" | "coin" | "bar";
const STORAGE_KEY = "merrion.sell-estimate.v1";

let counter = 0;
const nextId = () => `line-${Date.now().toString(36)}-${++counter}`;

const trim2 = (n: number) => String(Number(n.toFixed(2)));

/** A bar's size as a label: 1 oz, 100 oz, 100 g, 1 kg. */
export function barSizeLabel(grams: number): string {
  if (grams >= 1000 && Math.abs(grams / 1000 - Math.round(grams / 1000)) < 0.001) return `${Math.round(grams / 1000)} kg`;
  const oz = grams / GRAMS_PER_TROY_OUNCE;
  if (Math.round(oz) >= 1 && Math.abs(oz - Math.round(oz)) < 0.01) return `${Math.round(oz)} oz`;
  return formatWeight(grams);
}

const lower = (s: string) => s.toLowerCase();

/** The sell estimator page body: spot strip, heading, builder card, statement and the mobile bar. */
export function SellEstimator() {
  const catalog = useCatalog();
  const uid = useId();
  const loading = !!catalog.loading;

  const [items, setItems] = useState<SellItem[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [justAddedId, setJustAddedId] = useState<string | null>(null);
  const [pass, setPass] = useState<string | null>(null);

  const [metal, setMetal] = useState<Metal>("gold");
  const [kind, setKind] = useState<Kind>("jewellery");
  const [fineness, setFineness] = useState<JewelleryFineness>(917);
  const [weightText, setWeightText] = useState("");
  const [unit, setUnit] = useState<WeightUnit>("g");
  const [weightError, setWeightError] = useState("");
  const [coinId, setCoinId] = useState("");
  const [coinQuery, setCoinQuery] = useState("");
  const [barKey, setBarKey] = useState("");
  const [quantity, setQuantity] = useState(1);

  const [statementVisible, setStatementVisible] = useState(false);
  const statementRef = useRef<HTMLDivElement>(null);

  // The visitor's list lives in this browser only. Read after hydration so the prerendered page and the first render agree.
  useEffect(() => {
    try {
      setItems(parseItems(localStorage.getItem(STORAGE_KEY)));
    } catch {
      // Storage blocked: the list simply starts empty.
    }
    setHydrated(true);
  }, []);
  useEffect(() => {
    if (!hydrated) return;
    try {
      if (items.length === 0) localStorage.removeItem(STORAGE_KEY);
      else localStorage.setItem(STORAGE_KEY, serializeItems(items));
    } catch {
      // Storage full or blocked: the list still works for this visit.
    }
  }, [items, hydrated]);

  useEffect(() => {
    const el = statementRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([entry]) => setStatementVisible(!!entry?.isIntersecting), { threshold: 0.15 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const products: EstimateProduct[] = useMemo(
    () =>
      catalog.products.map((p) => {
        const fine = Number.parseFloat(p.purity ?? "");
        return { id: p.id, name: p.name, metal: p.metal, type: p.type, weightGrams: p.weightGrams, buybackPrice: p.buybackPrice ?? null, fineness: Number.isFinite(fine) ? fine : undefined };
      }),
    [catalog.products],
  );
  const rates: BuybackRates = useMemo(() => Object.fromEntries(catalog.spot.map((s) => [s.metal, s.buybackPerGram ?? null])), [catalog.spot]);
  const spotPerOunce = useMemo(() => Object.fromEntries(catalog.spot.map((s) => [s.metal, s.price])) as Partial<Record<Metal, number>>, [catalog.spot]);
  const failed = !loading && !hasPricedData(rates, products);
  const stale = !loading && !failed && catalog.state === "stale";
  const blocked = loading || failed;

  // A line keeps the product as it was picked; its price is read fresh from the catalogue, so a refresh updates it.
  const live: SellItem[] = items.map((i) => (i.kind === "product" ? { ...i, product: { ...(products.find((p) => p.id === i.product.id) ?? i.product), name: i.product.name } } : i));
  const result = estimate(live, loading ? {} : rates);
  const melt = meltValue(live, loading ? {} : spotPerOunce);
  const split = loading ? [] : splitByMetal(live, result.lines);

  const coins = useMemo(() => products.filter((p) => p.metal === metal && p.type === "coin"), [products, metal]);
  const shownCoins = coins.filter((c) => lower(c.name).includes(lower(coinQuery.trim())));
  // One chip per bar size; where several bars share a size, the one with a buyback price stands for it.
  const bars = useMemo(() => {
    const bySize = new Map<string, EstimateProduct>();
    for (const p of products.filter((x) => x.metal === metal && x.type === "bar").sort((a, b) => a.weightGrams - b.weightGrams)) {
      const key = barSizeLabel(p.weightGrams);
      const have = bySize.get(key);
      if (!have || (have.buybackPrice == null && p.buybackPrice != null)) bySize.set(key, p);
    }
    return [...bySize.entries()].map(([label, product]) => ({ label, product: { ...product, name: `${label} ${lower(METAL_LABEL[metal])} bar` } }));
  }, [products, metal]);

  const pickMetal = (m: Metal) => {
    setMetal(m);
    setCoinId("");
    setBarKey("");
    setCoinQuery("");
    if (m !== "gold" && kind === "jewellery") setKind("coin");
  };

  /** The item the builder would add now, or null while it is incomplete. */
  const draft: SellItem | null = (() => {
    if (kind === "jewellery") {
      const w = parseWeight(weightText);
      return weightToMilligrams(w, unit) > 0 ? { id: "draft", kind: "jewellery", metal: "gold", weight: w, unit, fineness, quantity: 1 } : null;
    }
    if (kind === "coin") {
      const c = coins.find((p) => p.id === coinId);
      return c ? { id: "draft", kind: "product", product: c, quantity } : null;
    }
    const b = bars.find((x) => x.label === barKey);
    return b ? { id: "draft", kind: "product", product: b.product, quantity } : null;
  })();
  const draftCents = draft ? estimateLine(draft.kind === "product" ? { ...draft, product: products.find((p) => p.id === draft.product.id) ?? draft.product } : draft, loading ? {} : rates).cents : null;
  const previewName = draft ? (draft.kind === "jewellery" ? `${formatEnteredWeight(draft.weight, draft.unit)} ${JEWELLERY_PURITIES.find((p) => p.fineness === draft.fineness)!.carat}ct jewellery` : `${draft.quantity > 1 ? `${draft.quantity} × ` : ""}${draft.kind === "product" ? draft.product.name : ""}`) : "";

  const add = () => {
    if (kind === "jewellery" && !draft) {
      setWeightError("Enter a weight above zero.");
      return;
    }
    if (!draft || blocked) return;
    setWeightError("");
    const id = nextId();
    if (draft.kind === "product") {
      const existing = items.find((i) => i.kind === "product" && i.product.id === draft.product.id);
      if (existing && existing.kind === "product") {
        setItems((cur) => cur.map((i) => (i === existing ? { ...i, quantity: Math.min(999, i.quantity + draft.quantity) } : i)));
        setJustAddedId(existing.id);
      } else {
        setItems((cur) => [...cur, { ...draft, id }]);
        setJustAddedId(id);
      }
      setQuantity(1);
    } else {
      setItems((cur) => [...cur, { ...draft, id }]);
      setJustAddedId(id);
      setWeightText("");
    }
  };

  const phone = FACTS.phone.value;
  const total = formatCents(result.totalCents);
  const toStatement = () => statementRef.current?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
  const card = "border-hairline bg-card rounded-2xl border p-[22px]";
  const fieldLabel = "text-muted-foreground text-xs font-semibold tracking-widest uppercase";

  return (
    <div className="sell-tool">
      <SpotStrip prices={catalog.spot} asOf={catalog.asOf} loading={loading} stale={!loading && catalog.state === "stale"} />
      <div className="mx-auto max-w-[1312px] px-4 pt-8 pb-28 sm:px-6 sm:pt-12 lg:px-8 min-[860px]:pb-16 xl:px-20">
        <h1 className="font-sans text-[clamp(32px,5vw,50px)] leading-[1.05] font-semibold tracking-tight">What would we pay for your gold?</h1>
        <p className="text-muted-foreground mt-4 max-w-2xl text-base leading-7 sm:text-lg">
          {SELL_GOLD.intro} Add your items to see a rough buyback total at today&apos;s prices. Nothing is sent to us.
        </p>

        {loading && (
          <p role="status" className="bg-muted mt-5 rounded-md px-3 py-2 text-sm">
            Loading today&apos;s prices.
          </p>
        )}
        {failed && (
          <p role="alert" className="bg-warning text-warning-text mt-5 rounded-md px-3 py-2 text-sm">
            We could not load prices just now, so we cannot show an estimate. Call us on {phone.display} for a price.
          </p>
        )}
        {stale && (
          <p role="status" className="bg-warning text-warning-text mt-5 rounded-md px-3 py-2 text-sm">
            Prices are delayed, so this estimate may be out of date. Call us for a live price.
          </p>
        )}

        <div className="mt-8 grid grid-cols-[minmax(0,1fr)] items-start gap-6 min-[860px]:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
          <section aria-label="Build your estimate" className={`${card} flex flex-col gap-6`}>
            <div className="flex flex-col gap-2.5">
              <StepTitle n={1}>Which metal?</StepTitle>
              <Segmented<Metal> label="Metal" value={metal} onChange={pickMetal} options={METALS.map((m) => ({ value: m, label: METAL_LABEL[m] }))} />
            </div>

            <div className="flex flex-col gap-2.5">
              <StepTitle n={2}>What is it?</StepTitle>
              <div role="group" aria-label="Type of item" className="flex flex-wrap gap-2">
                {metal === "gold" && (
                  <Chip selected={kind === "jewellery"} onClick={() => setKind("jewellery")}>
                    Jewellery or scrap
                  </Chip>
                )}
                <Chip selected={kind === "coin"} onClick={() => setKind("coin")}>
                  Coin
                </Chip>
                <Chip selected={kind === "bar"} onClick={() => setKind("bar")}>
                  Bar
                </Chip>
              </div>
            </div>

            {kind === "jewellery" && (
              <>
                <div className="flex flex-col gap-2.5">
                  <StepTitle n={3}>Purity</StepTitle>
                  <div role="group" aria-label="Purity" className="flex flex-wrap gap-2">
                    {JEWELLERY_PURITIES.map((p) => (
                      <Chip key={p.fineness} selected={fineness === p.fineness} onClick={() => setFineness(p.fineness)}>
                        {p.carat}ct <span className={`text-xs font-normal tabular-nums ${fineness === p.fineness ? "opacity-70" : "text-muted-foreground"}`}>{p.fineness}</span>
                      </Chip>
                    ))}
                  </div>
                </div>
                <div className="flex flex-col gap-2.5">
                  <StepTitle n={4}>
                    <label htmlFor={`${uid}-weight`}>Weight</label>
                  </StepTitle>
                  <WeightControl id={`${uid}-weight`} text={weightText} onText={(t) => { setWeightText(t); setWeightError(""); }} unit={unit} onUnit={setUnit} error={weightError} onEnter={add} />
                </div>
              </>
            )}

            {kind === "coin" && (
              <>
                <div className="flex flex-col gap-2.5">
                  <StepTitle n={3}>Which coin?</StepTitle>
                  <label htmlFor={`${uid}-coin-search`} className="sr-only">
                    Search {lower(METAL_LABEL[metal])} coins
                  </label>
                  <input id={`${uid}-coin-search`} type="search" value={coinQuery} onChange={(e) => setCoinQuery(e.target.value)} placeholder="Search coins" autoComplete="off" className={`${focusRing} bg-card border-hairline h-11 rounded-xl border px-3 text-sm`} />
                  {shownCoins.length === 0 ? (
                    <p className="text-muted-foreground text-sm">{coins.length === 0 ? `We have no ${lower(METAL_LABEL[metal])} coins listed.` : "No coin matches that search."}</p>
                  ) : (
                    <ul className="grid max-h-72 grid-cols-2 gap-2 overflow-y-auto p-1 sm:grid-cols-3 min-[860px]:grid-cols-2 xl:grid-cols-3">
                      {shownCoins.map((c) => (
                        <li key={c.id}>
                          <button
                            type="button"
                            aria-pressed={coinId === c.id}
                            onClick={() => setCoinId(c.id)}
                            className={`${focusRing} flex min-h-14 w-full flex-col items-start justify-center rounded-xl border px-3 py-2 text-left transition-shadow ${coinId === c.id ? "border-gold ring-gold ring-2" : "border-hairline bg-card hover:border-gold"}`}
                          >
                            <span className="text-sm leading-tight font-medium">{c.name}</span>
                            {c.fineness && <span className="text-muted-foreground text-xs tabular-nums">{trim2((c.weightGrams * c.fineness) / 1000)} g fine</span>}
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                <div className="flex flex-col gap-2.5">
                  <StepTitle n={4}>How many?</StepTitle>
                  <Stepper value={quantity} onChange={setQuantity} label="Quantity" />
                </div>
              </>
            )}

            {kind === "bar" && (
              <>
                <div className="flex flex-col gap-2.5">
                  <StepTitle n={3}>Bar size</StepTitle>
                  {bars.length === 0 ? (
                    <p className="text-muted-foreground text-sm">We have no {lower(METAL_LABEL[metal])} bars listed.</p>
                  ) : (
                    <div role="group" aria-label="Bar size" className="flex flex-wrap gap-2">
                      {bars.map((b) => (
                        <Chip key={b.label} selected={barKey === b.label} onClick={() => setBarKey(b.label)}>
                          {b.label}
                        </Chip>
                      ))}
                    </div>
                  )}
                </div>
                <div className="flex flex-col gap-2.5">
                  <StepTitle n={4}>How many?</StepTitle>
                  <Stepper value={quantity} onChange={setQuantity} label="Quantity" />
                </div>
              </>
            )}

            <div className="border-hairline border-t pt-5">
              <p className={fieldLabel}>This item</p>
              <p aria-live="polite" className="mt-2 flex items-baseline gap-2 text-sm">
                <span className="max-w-[60%] truncate">{previewName || <span className="text-muted-foreground">Choose an item above</span>}</span>
                <span aria-hidden="true" className="border-hairline mb-1 h-px min-w-4 flex-1 self-end border-b border-dotted" />
                <span className="font-semibold tabular-nums">{!draft ? "" : loading ? "Loading" : draftCents === null ? <span className="text-muted-foreground font-normal">Price on request</span> : formatCents(draftCents)}</span>
              </p>
              <button type="button" onClick={add} disabled={blocked || (kind !== "jewellery" && !draft)} className={`${focusRing} bg-inverse text-inverse-foreground mt-4 h-[52px] w-full rounded-xl text-base font-semibold transition-opacity hover:opacity-90 disabled:opacity-45`}>
                Add to estimate
              </button>
            </div>
          </section>

          <div ref={statementRef} id="statement" className="scroll-mt-4 min-[860px]:sticky min-[860px]:top-4">
            <Statement
              lines={live.map((item, i) => ({ item, estimate: result.lines[i]! }))}
              totalCents={result.totalCents}
              hasTotal={result.hasTotal}
              hasUnpriced={result.hasUnpriced}
              loading={loading}
              melt={melt}
              split={split}
              justAddedId={justAddedId}
              onRemove={(id) => setItems((cur) => cur.filter((i) => i.id !== id))}
              onClear={() => {
                setItems([]);
                setPass(null);
              }}
              onBook={() => setPass((cur) => cur ?? generateReference())}
              bookDisabled={items.length === 0 || loading}
            />
            {pass && items.length > 0 && <VisitPass key={pass} reference={pass} count={items.reduce((n, i) => n + i.quantity, 0)} totalCents={result.totalCents} hasTotal={result.hasTotal} />}
          </div>
        </div>
      </div>

      <div className={`bg-inverse text-inverse-foreground fixed inset-x-0 bottom-0 z-30 flex items-center justify-between gap-3 px-4 py-3 min-[860px]:hidden ${statementVisible ? "invisible" : ""}`} style={{ paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))" }}>
        <p className="text-sm">
          Estimate <span className="font-heading text-xl tabular-nums">{loading ? "…" : result.hasTotal || items.length === 0 ? `€${new Intl.NumberFormat("en-IE").format(Math.floor(result.totalCents / 100))}` : "on request"}</span>
        </p>
        <button type="button" onClick={toStatement} className={`${focusRing} bg-gold text-primary-foreground min-h-11 rounded-xl px-5 text-sm font-semibold`}>
          See statement
        </button>
      </div>
    </div>
  );
}
