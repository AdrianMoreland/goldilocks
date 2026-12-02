import { useEffect, useState } from "react";
import { Link } from "react-router";
import { Button } from "@goldilocks/ui/button";

import { StoreLayout } from "../components/store-layout";
import { BANK, getBranch } from "../config/company";
import { en } from "../i18n/en";
import { estimateCollectionDate, formatLongDate } from "../lib/dates";
import { formatDublinDateTime, formatEuro } from "../lib/format";
import { loadOrderRequest, type OrderRequest } from "../lib/order-request";

export function meta() {
  return [{ title: en.confirmation.metaTitle }, { name: "robots", content: "noindex" }];
}

function Detail({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4">
      <dt className="text-muted-foreground text-sm">{label}</dt>
      <dd className="font-medium tabular-nums">{children}</dd>
    </div>
  );
}

export default function CheckoutConfirmation() {
  // sessionStorage exists only in the browser, so the request is read after hydration.
  const [state, setState] = useState<{ status: "loading" } | { status: "missing" } | { status: "ready"; request: OrderRequest }>({ status: "loading" });
  useEffect(() => {
    const request = loadOrderRequest();
    setState(request ? { status: "ready", request } : { status: "missing" });
  }, []);

  if (state.status !== "ready") {
    return (
      <StoreLayout>
        <div className="mx-auto max-w-3xl px-6 py-16 text-center">
          {state.status === "loading" ? (
            <p className="text-muted-foreground" role="status">
              {en.confirmation.loading}
            </p>
          ) : (
            <>
              <h1 className="font-heading text-3xl">{en.confirmation.noRequest}</h1>
              <p className="text-muted-foreground mt-3">{en.confirmation.noRequestHint}</p>
              <Button asChild className="mt-6">
                <Link to="/buy">{en.confirmation.backToStore}</Link>
              </Button>
            </>
          )}
        </div>
      </StoreLayout>
    );
  }

  const { request } = state;
  const branch = getBranch(request.branch);
  const collection = branch ? estimateCollectionDate(new Date(request.createdAt), branch.collectionLeadDays) : null;

  return (
    <StoreLayout>
      <div className="mx-auto max-w-4xl px-6 py-10">
        <p className="text-gold-text text-xs font-semibold tracking-widest uppercase">{en.confirmation.title}</p>
        <h1 className="font-heading mt-2 text-4xl">{en.confirmation.thanks}</h1>
        <p className="text-muted-foreground mt-2">{en.confirmation.thanksHint}</p>
        {request.placedWhileClosed && <p className="bg-warning text-warning-text mt-4 rounded-md border px-4 py-3 text-sm">{en.confirmation.placedClosed}</p>}

        <div className="bg-card mt-8 rounded-lg border p-6">
          <p className="text-muted-foreground text-sm">{en.confirmation.reference}</p>
          <p className="mt-1 font-mono text-3xl font-semibold tracking-wider" data-testid="reference">
            {request.reference}
          </p>
          <p className="text-muted-foreground mt-1 text-sm">{en.confirmation.referenceHint}</p>
        </div>

        <div className="mt-6 grid gap-6 md:grid-cols-2">
          <section className="bg-card rounded-lg border p-6" aria-labelledby="items-title">
            <h2 id="items-title" className="font-heading text-xl">
              {en.confirmation.items}
            </h2>
            <ul className="mt-4 flex flex-col gap-3">
              {request.lines.map((line, i) => (
                <li key={i} className="flex justify-between gap-3 text-sm">
                  <span>
                    {line.quantity} × {line.name}
                  </span>
                  <span className="font-medium tabular-nums">{formatEuro(line.lineTotal)}</span>
                </li>
              ))}
            </ul>
            <div className="mt-4 flex items-baseline justify-between border-t pt-4">
              <span className="text-sm font-semibold">{en.confirmation.indicativeTotal}</span>
              <span className="text-price-text text-2xl font-semibold tabular-nums">{formatEuro(request.indicativeTotal)}</span>
            </div>
            <p className="text-muted-foreground mt-2 text-xs">{en.confirmation.priceAsOf(formatDublinDateTime(new Date(request.spotAsOf)))}</p>
            <p className="text-muted-foreground mt-1 text-sm">{en.confirmation.indicativeNote}</p>
          </section>

          <div className="flex flex-col gap-6">
            <section className="bg-card rounded-lg border p-6" aria-labelledby="collection-title">
              <h2 id="collection-title" className="font-heading text-xl">
                {en.confirmation.collectionTitle}
              </h2>
              <dl className="mt-4 flex flex-col gap-3">
                <Detail label={en.confirmation.branch}>{branch ? `${branch.name}, ${branch.address}` : request.branch}</Detail>
                {collection && <Detail label={en.confirmation.estimatedCollection}>{formatLongDate(collection)}</Detail>}
              </dl>
              <p className="text-muted-foreground mt-3 text-sm">{en.confirmation.estimatedNote}</p>
            </section>

            <section className="bg-card rounded-lg border p-6" aria-labelledby="bank-title">
              <h2 id="bank-title" className="font-heading text-xl">
                {en.confirmation.bankTitle}
              </h2>
              <p className="text-muted-foreground mt-1 text-sm">{en.confirmation.bankHint}</p>
              <dl className="mt-4 flex flex-col gap-3">
                <Detail label={en.confirmation.accountName}>{BANK.accountName}</Detail>
                <Detail label={en.confirmation.iban}>{BANK.iban}</Detail>
                <Detail label={en.confirmation.bic}>{BANK.bic}</Detail>
                <Detail label={en.confirmation.paymentReference}>{request.reference}</Detail>
              </dl>
            </section>
          </div>
        </div>

        <section className="bg-card mt-6 rounded-lg border p-6" aria-labelledby="steps-title">
          <h2 id="steps-title" className="font-heading text-xl">
            {en.confirmation.stepsTitle}
          </h2>
          <ol className="mt-4 flex flex-col gap-3">
            {en.confirmation.steps.map((step, i) => (
              <li key={step} className="flex gap-3">
                <span aria-hidden="true" className="bg-primary text-primary-foreground flex size-7 shrink-0 items-center justify-center rounded-full text-sm font-semibold">
                  {i + 1}
                </span>
                <span className="pt-0.5">{step}</span>
              </li>
            ))}
          </ol>
        </section>

        <div className="mt-6 flex flex-wrap gap-3 print:hidden">
          <Button type="button" onClick={() => window.print()}>
            {en.confirmation.print}
          </Button>
          <Button asChild variant="outline">
            <Link to="/buy">{en.confirmation.backToStore}</Link>
          </Button>
        </div>
      </div>
    </StoreLayout>
  );
}
