import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router";
import { Button } from "@goldilocks/ui/button";
import { Checkbox } from "@goldilocks/ui/checkbox";
import { Input } from "@goldilocks/ui/input";
import { Label } from "@goldilocks/ui/label";

import { MarketClosedDialog } from "../components/market-closed-dialog";
import { PaymentOptionsDialog } from "../components/payment-options-dialog";
import { StoreLayout } from "../components/store-layout";
import { BRANCHES, getBranch } from "../config/company";
import { en } from "../i18n/en";
import { priceCart, useCart } from "../lib/cart";
import { useCatalog } from "../lib/catalog";
import { estimateCollectionDate, formatLongDate, isOpen, nextOpening } from "../lib/dates";
import { formatEuro } from "../lib/format";
import { saveOrderRequest, validateDetails, type CheckoutDetails, type FieldErrors } from "../lib/order-request";
import { generateReference } from "../lib/reference";

export function meta() {
  return [{ title: en.checkout.metaTitle }];
}

const INITIAL: Partial<CheckoutDetails> = { name: "", email: "", phone: "", branch: undefined, notes: "", terms: undefined };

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

export default function Checkout() {
  const catalog = useCatalog();
  const cart = useCart();
  const navigate = useNavigate();
  const priced = priceCart(cart.lines, catalog.products);

  const [form, setForm] = useState<Partial<CheckoutDetails>>(INITIAL);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [closedOpen, setClosedOpen] = useState(false);
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [placedWhileClosed, setPlacedWhileClosed] = useState(false);
  const [now, setNow] = useState<Date>(() => new Date());

  const branch = form.branch ? getBranch(form.branch) : undefined;
  const set = <K extends keyof CheckoutDetails>(key: K, value: CheckoutDetails[K] | undefined) => setForm((f) => ({ ...f, [key]: value }));
  const estimate = useMemo(() => (branch ? estimateCollectionDate(now, branch.collectionLeadDays) : null), [branch, now]);
  const canPlace = priced.total !== null;

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const result = validateDetails(form);
    setErrors(result.ok ? {} : result.errors);
    if (!result.ok || !canPlace) return;
    const at = new Date();
    setNow(at);
    const open = isOpen(at, getBranch(result.data.branch)!.hours);
    setPlacedWhileClosed(!open);
    if (open) setPaymentOpen(true);
    else setClosedOpen(true);
  };

  const place = () => {
    const result = validateDetails(form);
    if (!result.ok || priced.total === null) return;
    const at = new Date();
    saveOrderRequest({
      reference: generateReference(at),
      createdAt: at.toISOString(),
      spotAsOf: catalog.asOf,
      customer: { name: result.data.name, email: result.data.email, phone: result.data.phone, notes: result.data.notes },
      branch: result.data.branch,
      lines: priced.lines.map((l) => ({ name: l.line.name, quantity: l.line.quantity, unitPrice: l.unitPrice ?? 0, lineTotal: l.lineTotal ?? 0 })),
      indicativeTotal: priced.total,
      placedWhileClosed,
    });
    cart.clear();
    void navigate("/checkout/confirmation");
  };

  if (cart.lines.length === 0) {
    return (
      <StoreLayout>
        <div className="mx-auto max-w-3xl px-6 py-16 text-center">
          <h1 className="font-heading text-4xl">{en.checkout.title}</h1>
          <p className="text-muted-foreground mt-4">{en.checkout.emptyCart}</p>
          <Button asChild className="mt-6">
            <Link to="/buy">{en.cart.backToStore}</Link>
          </Button>
        </div>
      </StoreLayout>
    );
  }

  const invalid = (key: keyof CheckoutDetails) => (errors[key] ? { "aria-invalid": true, "aria-describedby": `${String(key)}-error` } : {});
  const closedFor = branch ?? BRANCHES[0]!;

  return (
    <StoreLayout>
      <div className="mx-auto max-w-5xl px-6 py-10">
        <h1 className="font-heading text-4xl">{en.checkout.title}</h1>
        <p className="text-muted-foreground mt-2 max-w-2xl">{en.checkout.intro}</p>

        <form noValidate onSubmit={submit} className="mt-8 grid gap-8 lg:grid-cols-[1fr_340px]">
          <div className="flex flex-col gap-8">
            <section className="bg-card flex flex-col gap-4 rounded-lg border p-5">
              <h2 className="font-heading text-xl">{en.checkout.yourDetails}</h2>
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
            </section>

            <fieldset className="bg-card flex flex-col gap-3 rounded-lg border p-5" aria-describedby="branch-hint">
              <legend className="font-heading px-1 text-xl">{en.checkout.collection}</legend>
              <p id="branch-hint" className="text-muted-foreground text-sm">
                {en.checkout.collectionHint}
              </p>
              <div role="radiogroup" aria-label={en.checkout.branch} className="grid gap-3 sm:grid-cols-2">
                {BRANCHES.map((b) => (
                  <label key={b.id} className={`flex cursor-pointer flex-col gap-1 rounded-md border p-4 has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-ring/50 ${form.branch === b.id ? "border-gold bg-secondary ring-1 ring-gold" : "hover:bg-accent/50"}`}>
                    <span className="flex items-center gap-2 font-medium">
                      <input type="radio" name="branch" value={b.id} checked={form.branch === b.id} onChange={() => set("branch", b.id)} className="accent-[var(--gold)]" />
                      {b.name}
                    </span>
                    <span className="text-muted-foreground text-sm">{b.address}</span>
                  </label>
                ))}
              </div>
              {errors.branch && <p className="text-destructive text-sm">{errors.branch}</p>}
              {estimate && <p className="text-sm font-medium">{en.checkout.estimate(formatLongDate(estimate))}</p>}
            </fieldset>

            <section className="bg-card flex flex-col gap-3 rounded-lg border p-5">
              <Field id="notes" label={en.checkout.notes} error={errors.notes}>
                <textarea id="notes" rows={3} value={form.notes ?? ""} onChange={(e) => set("notes", e.target.value)} {...invalid("notes")} className="border-input bg-background focus-visible:border-ring focus-visible:ring-ring/50 min-h-20 w-full rounded-md border px-3 py-2 text-sm focus-visible:ring-4 focus-visible:outline-hidden" />
              </Field>
              <p className="text-muted-foreground -mt-1 text-xs">{en.checkout.notesHint}</p>
              <div className="flex flex-col gap-1.5">
                <div className="flex items-start gap-2">
                  <Checkbox id="terms" className="mt-0.5" checked={form.terms === true} onCheckedChange={(on) => set("terms", on === true ? true : undefined)} aria-invalid={errors.terms ? true : undefined} aria-describedby={errors.terms ? "terms-error" : undefined} />
                  <Label htmlFor="terms" className="font-normal leading-snug">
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
            </section>
          </div>

          <aside className="bg-card h-fit rounded-lg border p-5 lg:sticky lg:top-6" aria-label={en.checkout.summary}>
            <h2 className="font-heading text-xl">{en.checkout.summary}</h2>
            <ul className="mt-4 flex flex-col gap-3">
              {priced.lines.map(({ line, lineTotal }) => (
                <li key={line.productId} className="flex justify-between gap-3 text-sm">
                  <span>
                    {line.quantity} × {line.name}
                  </span>
                  <span className="font-medium tabular-nums">{lineTotal !== null ? formatEuro(lineTotal) : en.none}</span>
                </li>
              ))}
            </ul>
            <div className="mt-4 flex items-baseline justify-between border-t pt-4">
              <span className="text-sm font-semibold">{en.cart.total}</span>
              <span className="text-price-text text-xl font-semibold tabular-nums">{priced.total !== null ? formatEuro(priced.total) : en.none}</span>
            </div>
            <p className="text-muted-foreground mt-2 text-sm">{en.cart.notice}</p>
            {!canPlace && (
              <p role="status" className="bg-warning text-warning-text mt-3 rounded-md border px-3 py-2 text-sm">
                {catalog.state === "stale" ? en.cart.stale : en.cart.lineUnavailable}
              </p>
            )}
            {Object.keys(errors).length > 0 && (
              <p role="alert" className="text-destructive mt-3 text-sm">
                {en.checkout.fixErrors}
              </p>
            )}
            <Button type="submit" className="mt-5 w-full" disabled={!canPlace}>
              {en.checkout.place}
            </Button>
            <Button asChild variant="link" className="text-gold-text mt-1 w-full underline decoration-1 underline-offset-4">
              <Link to="/cart">{en.checkout.editCart}</Link>
            </Button>
          </aside>
        </form>
      </div>

      <MarketClosedDialog
        open={closedOpen}
        onOpenChange={setClosedOpen}
        nextOpening={nextOpening(now, closedFor.hours)}
        onConfirm={() => {
          setClosedOpen(false);
          setPaymentOpen(true);
        }}
      />
      <PaymentOptionsDialog open={paymentOpen} onOpenChange={setPaymentOpen} onConfirm={place} />
    </StoreLayout>
  );
}
