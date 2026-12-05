import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router";
import { Button } from "@goldilocks/ui/button";
import { Checkbox } from "@goldilocks/ui/checkbox";
import { Input } from "@goldilocks/ui/input";
import { Label } from "@goldilocks/ui/label";

import { ProductImage } from "../components/product-image";
import { StoreLayout } from "../components/store-layout";
import { BRANCHES, getBranch } from "../config/company";
import { PAYMENT_OPTIONS, PRICE_NOTICE, withCashFee } from "../config/order-notices";
import { en } from "../i18n/en";
import { shop } from "../i18n/shop";
import { QuantityStepper } from "../components/quantity-stepper";
import { priceCart, useCart, useCartBranch } from "../lib/cart";
import { useCatalog } from "../lib/catalog";
import { readinessForAll, soonestBranch, type BranchReadiness, type ReadyLine } from "../lib/collection";
import { formatShortDate, isOpen, nextOpening } from "../lib/dates";
import { formatDublinDateTime, formatEuro } from "../lib/format";
import { PAYMENT_METHODS, saveOrderRequest, STEP_FIELDS, stepErrors, validateDetails, type CheckoutDetails, type CheckoutStep, type FieldErrors } from "../lib/order-request";
import { generateReference } from "../lib/reference";
import type { StoreProduct } from "../lib/store-types";

export function meta() {
  return [{ title: en.checkout.metaTitle }];
}

const STEPS = Object.keys(STEP_FIELDS) as CheckoutStep[];
const INITIAL: Partial<CheckoutDetails> = { name: "", email: "", phone: "", branch: undefined, notes: "", paymentMethod: "bank", paymentAck: undefined, terms: undefined };

/** The four steps as a compact rail above the form: done, current, still to come. */
function StepRail({ open, done }: { open: CheckoutStep; done: CheckoutStep[] }) {
  return (
    <ol aria-label={en.checkout.progress} className="mb-4 flex flex-wrap items-center gap-x-2 gap-y-1.5 text-xs">
      {STEPS.map((step, i) => {
        const state = open === step ? "current" : done.includes(step) ? "done" : "next";
        return (
          <li key={step} className="flex items-center gap-2" aria-current={state === "current" ? "step" : undefined}>
            {i > 0 && <span aria-hidden="true" className="bg-border h-px w-4" />}
            <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-semibold ${state === "done" ? "bg-primary text-primary-foreground" : state === "current" ? "ring-gold bg-card ring-1" : "bg-muted text-muted-foreground"}`}>
              <span aria-hidden="true">{state === "done" ? "✓" : i + 1}</span>
              {en.checkout.steps[step]}
              <span className="sr-only"> ({en.confirmation.trackState[state]})</span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}

function Field({ id, label, error, children }: { id: string; label: string; error?: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {error && (
        <p id={`${id}-error`} className="text-destructive text-sm">
          {error}
        </p>
      )}
    </div>
  );
}

function readyText(line: ReadyLine): string {
  const name = line.product.name;
  switch (line.kind) {
    case "here":
      return en.checkout.readyHere(name);
    case "moved":
      return en.checkout.readyMoved(name, getBranch(line.from!)?.shortName ?? line.from!, formatShortDate(line.ready!));
    case "supplier":
      return en.checkout.readySupplier(name, formatShortDate(line.ready!));
    default:
      return en.checkout.readyUnavailable(name);
  }
}

/** One branch to collect from, with a ready line per item. */
function BranchOption({ option, checked, onSelect }: { option: BranchReadiness; checked: boolean; onSelect: () => void }) {
  const { branch, lines, readyBy } = option;
  return (
    <label className={`has-[:focus-visible]:ring-ring/50 flex min-h-11 cursor-pointer gap-3 rounded-2xl border p-4 transition-colors has-[:focus-visible]:ring-[3px] ${checked ? "border-gold bg-gold-soft/60 ring-gold ring-1" : "hover:border-gold/60"}`}>
      <input type="radio" name="branch" value={branch.code} checked={checked} onChange={onSelect} className="mt-1 size-4 shrink-0 accent-[var(--gold)]" />
      <span className="flex min-w-0 flex-1 flex-col gap-2">
        <span className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <span className="font-semibold">{branch.name}</span>
          {readyBy && <span className={`text-sm font-semibold tabular-nums ${checked ? "text-gold-text" : "text-muted-foreground"}`}>{en.checkout.everythingReady(formatShortDate(readyBy))}</span>}
        </span>
        <span className="text-muted-foreground -mt-1.5 text-xs">{branch.address}</span>
        <span className="flex flex-col gap-1">
          {lines.map((line) => (
            <span key={line.product.id} className="flex items-start gap-2 text-sm">
              <span aria-hidden="true" className={`mt-1.5 size-2 shrink-0 rounded-full ${line.kind === "here" ? "bg-gold" : "border-muted-foreground border"}`} />
              <span>{readyText(line)}</span>
            </span>
          ))}
        </span>
      </span>
    </label>
  );
}

interface StepProps {
  step: CheckoutStep;
  index: number;
  state: "open" | "done" | "next";
  summary?: React.ReactNode;
  onEdit: () => void;
  headingRef: (el: HTMLHeadingElement | null) => void;
  children: React.ReactNode;
}

/** A folding step: open with its fields, folded to one line with Edit once done, or waiting its turn. */
function Step({ step, index, state, summary, onEdit, headingRef, children }: StepProps) {
  const title = en.checkout.steps[step];
  const id = `step-${step}`;
  if (state === "open") {
    return (
      <section aria-labelledby={id} className="bg-card ring-gold/70 rounded-2xl border p-5 ring-1 sm:p-6">
        <div className="flex items-center gap-3">
          <span aria-hidden="true" className="border-gold text-gold-text flex size-8 shrink-0 items-center justify-center rounded-full border-2 text-sm font-bold">
            {index + 1}
          </span>
          <h2 id={id} ref={headingRef} tabIndex={-1} className="text-xl outline-hidden sm:text-2xl">
            {title}
          </h2>
        </div>
        <div className="mt-4">{children}</div>
      </section>
    );
  }
  if (state === "done") {
    return (
      <section aria-labelledby={id} className="bg-card flex items-center gap-3 rounded-2xl border px-5 py-4">
        <span aria-hidden="true" className="bg-primary text-primary-foreground flex size-8 shrink-0 items-center justify-center rounded-full">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3">
            <path d="m5 12 5 5 9-10" />
          </svg>
        </span>
        <div className="min-w-0 flex-1">
          <h2 id={id} className="font-sans text-[0.9375rem] font-semibold tracking-normal">
            {title} <span className="sr-only">({en.checkout.stepDone})</span>
          </h2>
          <p className="text-muted-foreground truncate text-sm">{summary}</p>
        </div>
        <button type="button" onClick={onEdit} className="text-gold-text focus-visible:ring-ring/50 rounded-sm text-sm font-medium underline underline-offset-4 focus-visible:ring-[3px] focus-visible:outline-hidden">
          {en.checkout.edit}
          <span className="sr-only"> {title}</span>
        </button>
      </section>
    );
  }
  return (
    <section aria-labelledby={id} className="bg-card/50 flex items-center gap-3 rounded-lg border border-dashed px-5 py-4">
      <span aria-hidden="true" className="text-muted-foreground flex size-8 shrink-0 items-center justify-center rounded-full border text-sm font-semibold">
        {index + 1}
      </span>
      <h2 id={id} className="text-muted-foreground font-sans text-[0.9375rem] font-medium tracking-normal">
        {title}
      </h2>
    </section>
  );
}

export default function Checkout() {
  const catalog = useCatalog();
  const cart = useCart();
  const [cartBranch] = useCartBranch();
  const navigate = useNavigate();
  const priced = priceCart(cart.lines, catalog.products);

  const [form, setForm] = useState<Partial<CheckoutDetails>>(INITIAL);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [open, setOpen] = useState<CheckoutStep>("details");
  const [done, setDone] = useState<CheckoutStep[]>([]);
  // The clock is read after hydration, so the prerendered page and the first render agree.
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => setNow(new Date()), []);

  const products = useMemo(() => priced.lines.flatMap((l) => (l.product ? [l.product] : [])) as StoreProduct[], [priced.lines]);
  const options = useMemo(() => (now ? readinessForAll(products, now) : []), [products, now]);

  // Offer the branch chosen in the cart, else the one where everything is ready first.
  useEffect(() => {
    if (form.branch || !options.length) return;
    const preferred = cartBranch ?? soonestBranch(options);
    if (preferred) setForm((f) => ({ ...f, branch: preferred }));
  }, [cartBranch, options, form.branch]);

  const headings = useRef<Partial<Record<CheckoutStep, HTMLHeadingElement | null>>>({});
  const moved = useRef(false);
  useEffect(() => {
    if (!moved.current) return;
    headings.current[open]?.focus();
  }, [open]);

  const set = <K extends keyof CheckoutDetails>(key: K, value: CheckoutDetails[K] | undefined) => setForm((f) => ({ ...f, [key]: value }));
  const branch = form.branch ? getBranch(form.branch) : undefined;
  const chosen = options.find((o) => o.branch.code === form.branch);
  const closedFor = branch ?? BRANCHES[0]!;
  const closed = now !== null && !isOpen(now, closedFor.hours);
  const canSend = priced.total !== null;

  const go = (step: CheckoutStep) => {
    moved.current = true;
    setOpen(step);
  };

  const finish = (step: CheckoutStep) => {
    const found = stepErrors(form, step);
    setErrors(found);
    if (Object.keys(found).length) return;
    const nextDone = done.includes(step) ? done : [...done, step];
    setDone(nextDone);
    const next = STEPS.find((s) => !nextDone.includes(s) && s !== step) ?? "review";
    go(next);
  };

  const send = (event: React.FormEvent) => {
    event.preventDefault();
    const result = validateDetails(form);
    if (!result.ok) {
      setErrors(result.errors);
      const first = STEPS.find((s) => (STEP_FIELDS[s] as readonly string[]).some((f) => f in result.errors));
      if (first && first !== open) go(first);
      return;
    }
    if (priced.total === null) return;
    const at = new Date();
    const target = getBranch(result.data.branch)!;
    const readyBy = readinessForAll(products, at).find((o) => o.branch.code === target.code)?.readyBy ?? null;
    saveOrderRequest({
      reference: generateReference(at),
      createdAt: at.toISOString(),
      spotAsOf: catalog.asOf,
      customer: { name: result.data.name, email: result.data.email, phone: result.data.phone, notes: result.data.notes },
      branch: result.data.branch,
      paymentMethod: result.data.paymentMethod,
      readyBy: readyBy ? readyBy.toISOString() : null,
      lines: priced.lines.map((l) => ({ name: l.line.name, quantity: l.line.quantity, unitPrice: l.unitPrice ?? 0, lineTotal: l.lineTotal ?? 0 })),
      indicativeTotal: priced.total,
      placedWhileClosed: !isOpen(at, target.hours),
    });
    cart.clear();
    void navigate("/checkout/confirmation");
  };

  if (cart.lines.length === 0) {
    return (
      <StoreLayout>
        <div className="mx-auto max-w-3xl px-6 py-16 text-center">
          <h1 className="text-4xl">{en.checkout.title}</h1>
          <p className="text-muted-foreground mt-4">{en.checkout.emptyCart}</p>
          <Button asChild className="mt-6">
            <Link to="/buy">{en.cart.backToStore}</Link>
          </Button>
        </div>
      </StoreLayout>
    );
  }

  const invalid = (key: keyof CheckoutDetails) => (errors[key] ? { "aria-invalid": true, "aria-describedby": `${String(key)}-error` } : {});
  const stateOf = (step: CheckoutStep): StepProps["state"] => (open === step ? "open" : done.includes(step) ? "done" : "next");
  const stepProps = (step: CheckoutStep) => ({
    step,
    index: STEPS.indexOf(step),
    state: stateOf(step),
    onEdit: () => go(step),
    headingRef: (el: HTMLHeadingElement | null) => {
      headings.current[step] = el;
    },
  });
  const paymentLine = en.checkout.paymentSummaryFor(en.checkout.methods[form.paymentMethod ?? "bank"].title);
  const collectLine = branch ? (chosen?.readyBy ? en.checkout.collectSummary(branch.name, formatShortDate(chosen.readyBy)) : branch.name) : "";

  return (
    <StoreLayout cartBar={false}>
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:py-10">
        {closed && now && (
          <p role="status" className="bg-warning text-warning-text mb-6 flex items-start gap-3 rounded-md border border-current/25 px-4 py-3 text-sm">
            <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="mt-px shrink-0">
              <circle cx="12" cy="12" r="9" />
              <path d="M12 7v5l3 2" />
            </svg>
            <span>
              <strong className="font-semibold">{en.checkout.marketClosed}</strong> {en.checkout.marketClosedBody} <strong className="font-semibold tabular-nums">{formatDublinDateTime(nextOpening(now, closedFor.hours))}</strong>.
            </span>
          </p>
        )}

        <h1 className="text-3xl sm:text-4xl">{en.checkout.title}</h1>
        <p className="text-muted-foreground mt-2 max-w-2xl">{en.checkout.intro}</p>

        <form noValidate onSubmit={send} className="mt-8 grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-8">
          <div className="flex min-w-0 flex-col gap-3">
            <StepRail open={open} done={done} />
            <Step {...stepProps("details")} summary={[form.name, form.email, form.phone].filter(Boolean).join(" · ")}>
              <div className="flex flex-col gap-4">
                <Field id="name" label={en.checkout.name} error={errors.name}>
                  <Input id="name" autoComplete="name" value={form.name ?? ""} onChange={(e) => set("name", e.target.value)} {...invalid("name")} />
                </Field>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field id="email" label={en.checkout.email} error={errors.email}>
                    <Input id="email" type="email" autoComplete="email" value={form.email ?? ""} onChange={(e) => set("email", e.target.value)} {...invalid("email")} />
                  </Field>
                  <Field id="phone" label={en.checkout.phone} error={errors.phone}>
                    <Input id="phone" type="tel" autoComplete="tel" value={form.phone ?? ""} onChange={(e) => set("phone", e.target.value)} {...invalid("phone")} />
                  </Field>
                </div>
                <Button type="button" className="w-fit" onClick={() => finish("details")}>
                  {en.checkout.continue}
                </Button>
              </div>
            </Step>

            <Step {...stepProps("collection")} summary={collectLine}>
              <div className="flex flex-col gap-4">
                <p className="text-muted-foreground text-sm">{en.checkout.collectionIntro}</p>
                <div role="radiogroup" aria-label={en.checkout.branch} className="flex flex-col gap-3">
                  {options.map((option) => (
                    <BranchOption key={option.branch.code} option={option} checked={form.branch === option.branch.code} onSelect={() => set("branch", option.branch.code)} />
                  ))}
                </div>
                {errors.branch && <p className="text-destructive text-sm">{errors.branch}</p>}
                <p className="text-muted-foreground text-xs">{en.checkout.collectionHint}</p>
                <Field id="notes" label={en.checkout.notes} error={errors.notes}>
                  <textarea id="notes" rows={2} value={form.notes ?? ""} onChange={(e) => set("notes", e.target.value)} {...invalid("notes")} className="border-input bg-background focus-visible:border-ring focus-visible:ring-ring/50 min-h-16 w-full rounded-md border px-3 py-2 text-sm focus-visible:ring-[3px] focus-visible:outline-hidden" />
                </Field>
                <Button type="button" className="w-fit" onClick={() => finish("collection")}>
                  {en.checkout.continue}
                </Button>
              </div>
            </Step>

            <Step {...stepProps("payment")} summary={paymentLine}>
              <div className="flex flex-col gap-4 text-sm leading-relaxed">
                <p className="text-muted-foreground">{en.checkout.payIntro}</p>
                <fieldset>
                  <legend className="mb-2 font-semibold">{en.checkout.payMethods}</legend>
                  <div className="grid gap-3 md:grid-cols-3">
                    {PAYMENT_METHODS.map((method) => {
                      const copy = en.checkout.methods[method];
                      const checked = (form.paymentMethod ?? "bank") === method;
                      const total = priced.total;
                      return (
                        <label key={method} className={`has-[:focus-visible]:ring-ring/50 flex cursor-pointer flex-col gap-2 rounded-2xl border p-4 transition-colors has-[:focus-visible]:ring-[3px] ${checked ? "border-gold bg-gold-soft/60 ring-gold ring-1" : "hover:border-gold/60"}`}>
                          <span className="flex items-center gap-2">
                            <input type="radio" name="paymentMethod" value={method} checked={checked} onChange={() => set("paymentMethod", method)} className="size-4 shrink-0 accent-[var(--gold)]" />
                            <span className="font-semibold">{copy.title}</span>
                            {"tag" in copy && <span className="bg-primary text-primary-foreground ml-auto rounded-sm px-1.5 text-[0.6875rem] font-semibold">{copy.tag}</span>}
                          </span>
                          <span className="text-muted-foreground text-[0.8125rem]">{copy.note}</span>
                          {total !== null && (
                            <span className="mt-auto flex items-baseline gap-2 tabular-nums">
                              <span className={`font-bold ${checked ? "text-price-text" : ""}`}>{method === "bank" ? formatEuro(total) : en.checkout.approx(formatEuro(method === "cash" ? withCashFee(total) : total))}</span>
                              <span className="text-muted-foreground text-xs">{method === "cash" ? en.checkout.methods.cash.fee(formatEuro(withCashFee(total) - total)) : en.checkout.methods[method].fee}</span>
                            </span>
                          )}
                        </label>
                      );
                    })}
                  </div>
                </fieldset>
                <div className="flex flex-col gap-1.5">
                  <div className="flex items-start gap-2">
                    <Checkbox id="paymentAck" className="mt-0.5" checked={form.paymentAck === true} onCheckedChange={(on) => set("paymentAck", on === true ? true : undefined)} aria-invalid={errors.paymentAck ? true : undefined} aria-describedby={errors.paymentAck ? "paymentAck-error" : undefined} />
                    <Label htmlFor="paymentAck" className="leading-snug font-medium">
                      {en.checkout.paymentAck}
                    </Label>
                  </div>
                  {errors.paymentAck && (
                    <p id="paymentAck-error" className="text-destructive text-sm">
                      {errors.paymentAck}
                    </p>
                  )}
                </div>
                <Button type="button" className="w-fit" onClick={() => finish("payment")}>
                  {en.checkout.continue}
                </Button>
              </div>
            </Step>

            <Step {...stepProps("review")}>
              <div className="flex flex-col gap-4">
                <p className="text-muted-foreground text-sm">{en.checkout.reviewIntro}</p>
                <dl className="divide-y rounded-md border text-sm">
                  {(
                    [
                      [en.checkout.steps.details, [form.name, form.email, form.phone].filter(Boolean).join(" · "), "details"],
                      [en.checkout.collection, collectLine, "collection"],
                      [en.checkout.steps.payment, paymentLine, "payment"],
                      ...(form.notes?.trim() ? [[en.checkout.notes, form.notes.trim(), "collection"]] : []),
                    ] as [string, string, CheckoutStep][]
                  ).map(([label, value, step]) => (
                    <div key={label} className="flex flex-col gap-0.5 px-4 py-3 sm:flex-row sm:items-baseline sm:gap-4">
                      <dt className="text-muted-foreground w-36 shrink-0">{label}</dt>
                      <dd className="flex-1">{value || en.none}</dd>
                      <dd>
                        <button type="button" onClick={() => go(step)} className="text-gold-text focus-visible:ring-ring/50 rounded-sm text-xs underline underline-offset-4 focus-visible:ring-[3px] focus-visible:outline-hidden">
                          {en.checkout.editStep(label.toLowerCase())}
                        </button>
                      </dd>
                    </div>
                  ))}
                </dl>
                <div className="flex flex-col gap-1.5">
                  <div className="flex items-start gap-2">
                    <Checkbox id="terms" className="mt-0.5" checked={form.terms === true} onCheckedChange={(on) => set("terms", on === true ? true : undefined)} aria-invalid={errors.terms ? true : undefined} aria-describedby={errors.terms ? "terms-error" : undefined} />
                    <Label htmlFor="terms" className="leading-snug font-normal">
                      <span>
                        {en.checkout.terms}{" "}
                        <Link to="/terms-and-conditions/" className="text-gold-text underline underline-offset-4">
                          {en.checkout.termsLink}
                        </Link>
                      </span>
                    </Label>
                  </div>
                  {errors.terms && (
                    <p id="terms-error" className="text-destructive text-sm">
                      {errors.terms}
                    </p>
                  )}
                </div>
                {closed && now && <p className="text-warning-text bg-warning rounded-md px-3 py-2 text-sm">{en.checkout.closedNote}</p>}
                {Object.keys(errors).length > 0 && (
                  <p role="alert" className="text-destructive text-sm">
                    {en.checkout.fixErrors}
                  </p>
                )}
                <Button type="submit" size="lg" className="w-full sm:w-fit" disabled={!canSend}>
                  {en.checkout.place}
                </Button>
              </div>
            </Step>
          </div>

          <aside className="bg-card overflow-hidden rounded-2xl border lg:sticky lg:top-6" aria-labelledby="summary-title">
            <div className="flex items-baseline justify-between px-5 pt-5">
              <h2 id="summary-title" className="font-sans text-base font-semibold tracking-normal">
                {en.checkout.summary}
              </h2>
              <span className="text-muted-foreground text-xs tabular-nums">{shop.checkout.summaryItems(cart.count)}</span>
            </div>
            <ul className="mt-3 px-5">
              {priced.lines.map(({ line, product, lineTotal }) => (
                <li key={line.productId} className="border-hairline flex gap-3 border-b py-3 last:border-b-0">
                  <ProductImage src={product?.imageUrl} alt="" className="bg-gold-soft/60 size-14 shrink-0 rounded-xl p-1" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm leading-snug font-medium">{line.name}</p>
                      <button type="button" aria-label={shop.checkout.removeLine(line.name)} onClick={() => cart.remove(line.productId)} className="text-muted-foreground hover:text-foreground focus-visible:ring-ring/50 -mt-2 -mr-2 flex size-11 shrink-0 items-center justify-center rounded-md focus-visible:ring-[3px] focus-visible:outline-hidden">
                        <span aria-hidden="true">×</span>
                      </button>
                    </div>
                    <div className="mt-1 flex items-center justify-between gap-2">
                      <QuantityStepper size="sm" value={line.quantity} onChange={(q) => cart.setQuantity(line.productId, q)} label={en.product.quantityOf(line.name)} />
                      <span className="text-sm font-medium tabular-nums">{lineTotal !== null ? formatEuro(lineTotal) : en.none}</span>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
            <dl className="border-hairline mt-1 flex flex-col gap-2 border-t px-5 pt-4 text-sm">
              <div className="flex justify-between">
                <dt className="text-muted-foreground">{shop.checkout.collectLine}</dt>
                <dd className="font-medium">{shop.checkout.collectFree}</dd>
              </div>
              {form.paymentMethod === "cash" && priced.total !== null && (
                <div className="flex justify-between">
                  <dt className="text-muted-foreground">{shop.checkout.cashFeeLine}</dt>
                  <dd className="font-medium tabular-nums">{formatEuro(withCashFee(priced.total) - priced.total)}</dd>
                </div>
              )}
              <div className="border-hairline flex items-baseline justify-between border-t pt-3">
                <dt className="font-medium">{en.cart.total}</dt>
                <dd className="text-price-text text-2xl font-semibold tabular-nums">{priced.total !== null ? formatEuro(form.paymentMethod === "cash" ? withCashFee(priced.total) : priced.total) : en.none}</dd>
              </div>
            </dl>
            <div className="px-5 pt-3 pb-5">
              {collectLine && (
                <p className="text-sm">
                  {en.drawer.collectFrom}: {collectLine}
                </p>
              )}
              <p className="text-muted-foreground mt-3 text-xs leading-relaxed">
                {PRICE_NOTICE} {PAYMENT_OPTIONS.cashFee}
              </p>
              {!canSend && (
                <p role="status" className="bg-warning text-warning-text mt-3 rounded-md border px-3 py-2 text-sm">
                  {catalog.state === "stale" ? en.cart.stale : en.cart.lineUnavailable}
                </p>
              )}
              <ul className="text-muted-foreground mt-4 grid grid-cols-3 gap-2 text-center text-[0.6875rem]">
                {shop.checkout.secure.map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </ul>
              <Button asChild variant="link" className="text-gold-text mt-2 h-11 w-full px-0 underline decoration-1 underline-offset-4">
                <Link to="/cart">{en.checkout.backToCart}</Link>
              </Button>
            </div>
          </aside>
        </form>
      </div>
    </StoreLayout>
  );
}
