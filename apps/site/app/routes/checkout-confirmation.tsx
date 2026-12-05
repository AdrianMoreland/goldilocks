import { useEffect, useState } from "react";
import { Link } from "react-router";
import { Button } from "@goldilocks/ui/button";

import { StoreLayout } from "../components/store-layout";
import { BANK_ACCOUNTS, COMPANY, getBranch } from "../config/company";
import { en } from "../i18n/en";
import { shop } from "../i18n/shop";
import { bankText, collectionIcs } from "../lib/calendar";
import { formatLongDate, formatShortDate } from "../lib/dates";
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

/** The order journey (ReUI receipt-2): a vertical timeline, done steps filled, the current one ringed in gold. */
function Journey({ branchName, sentAt, collection }: { branchName: string; sentAt: Date; collection: Date | null }) {
  const CURRENT = 1;
  const texts = [formatDublinDateTime(sentAt), en.confirmation.track[1]!.text, en.confirmation.track[2]!.text, collection ? `${branchName} · ${formatShortDate(collection)}` : branchName, ""];
  return (
    <section aria-labelledby="track-title" className="bg-card rounded-2xl border p-5 sm:p-6">
      <h2 id="track-title" className="font-sans text-base font-semibold tracking-normal">
        {shop.receipt.journey}
      </h2>
      <ol className="mt-5">
        {shop.receipt.stepsAt.map((title, i) => {
          const state = i < CURRENT ? "done" : i === CURRENT ? "current" : "next";
          const last = i === shop.receipt.stepsAt.length - 1;
          return (
            <li key={title} className="relative flex gap-3 pb-6 last:pb-0" aria-current={state === "current" ? "step" : undefined}>
              {!last && <span aria-hidden="true" className={`absolute top-5 left-[9px] h-[calc(100%-1rem)] w-0.5 ${state === "done" ? "bg-foreground" : "bg-border"}`} />}
              <span aria-hidden="true" className={`relative z-10 mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border-2 ${state === "done" ? "border-foreground bg-foreground" : state === "current" ? "border-gold bg-background ring-gold/25 ring-4" : "border-border bg-card"}`}>
                {state === "done" && (
                  <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="var(--background)" strokeWidth="4">
                    <path d="m5 12 5 5 9-10" />
                  </svg>
                )}
                {state === "current" && <span className="bg-gold size-2 rounded-full" />}
              </span>
              <span className="flex flex-col">
                <span className={`text-sm font-medium ${state === "next" ? "text-muted-foreground" : ""}`}>
                  {title}
                  <span className="sr-only"> ({en.confirmation.trackState[state]})</span>
                </span>
                {texts[i] && <span className="text-muted-foreground text-xs">{texts[i]}</span>}
              </span>
            </li>
          );
        })}
      </ol>
      <div className="border-hairline mt-6 border-t pt-5">
        <p className="text-muted-foreground text-[0.6875rem] font-semibold tracking-[0.18em] uppercase">{shop.receipt.nextStep}</p>
        <p className="mt-2 text-sm leading-6">{shop.receipt.nextText}</p>
      </div>
    </section>
  );
}

function Tile({ title, hint, icon, ...rest }: { title: string; hint: string; icon: React.ReactNode } & ({ href: string; download?: string; target?: string } | { onClick: () => void })) {
  const className = "bg-card hover:border-gold focus-visible:ring-ring/50 flex items-start gap-3 rounded-lg border p-4 text-left focus-visible:ring-[3px] focus-visible:outline-hidden";
  const body = (
    <>
      <span aria-hidden="true" className="text-gold-text mt-0.5 shrink-0">
        {icon}
      </span>
      <span className="flex flex-col">
        <span className="font-semibold">{title}</span>
        <span className="text-muted-foreground text-[0.8125rem]">{hint}</span>
      </span>
    </>
  );
  return "href" in rest ? (
    <a className={className} href={rest.href} download={rest.download} target={rest.target} rel={rest.target ? "noopener" : undefined}>
      {body}
    </a>
  ) : (
    <button type="button" className={className} onClick={rest.onClick}>
      {body}
    </button>
  );
}

const icon = (d: string) => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d={d} />
  </svg>
);

/** Four one-tap jobs after sending: copy the bank details, put the collection in a calendar, WhatsApp, print. */
function ActionTiles({ request }: { request: OrderRequest }) {
  const [copied, setCopied] = useState(false);
  const branch = getBranch(request.branch);
  const date = request.readyBy ? new Date(request.readyBy) : null;
  const ics = date
    ? `data:text/calendar;charset=utf-8,${encodeURIComponent(collectionIcs({ reference: request.reference, date, title: en.confirmation.calendarTitle(request.reference), location: branch ? `${branch.name}, ${branch.address}` : request.branch }))}`
    : null;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(bankText(BANK_ACCOUNTS, request.reference));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard blocked: the details stay on the page below.
    }
  };
  return (
    <section aria-label={en.confirmation.actions} className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4 print:hidden">
      <Tile title={copied ? en.confirmation.copied : en.confirmation.copyBank} hint={en.confirmation.copyBankHint} onClick={copy} icon={icon("M8 8h11v13H8zM5 16H4V3h11v1")} />
      {ics && date && <Tile title={en.confirmation.calendar} hint={en.confirmation.calendarHint(formatShortDate(date), branch?.shortName ?? request.branch)} href={ics} download={`${request.reference}.ics`} icon={icon("M4 5h16v16H4zM4 10h16M9 3v4M15 3v4")} />}
      <Tile title={en.confirmation.whatsappTile} hint={en.confirmation.whatsappHint} href={`${COMPANY.whatsapp.href}?text=${encodeURIComponent(en.confirmation.whatsappText(request.reference))}`} target="_blank" icon={icon("M3 21l1.7-4.6A8.5 8.5 0 1 1 8 20z")} />
      <Tile title={en.confirmation.printTile} hint={en.confirmation.printHint} onClick={() => window.print()} icon={icon("M6 9V3h12v6M6 18H4v-7h16v7h-2M8 14h8v7H8z")} />
      <p role="status" className="sr-only">
        {copied ? en.confirmation.copied : ""}
      </p>
    </section>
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
  const collection = request.readyBy ? new Date(request.readyBy) : null;

  const sentAt = new Date(request.createdAt);
  const methodTitle = en.checkout.methods[request.paymentMethod ?? "bank"].title;

  return (
    <StoreLayout>
      <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-10">
        <section className="bg-card flex flex-col gap-5 rounded-2xl border p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
          <div className="min-w-0">
            <p className="flex flex-wrap items-center gap-2 text-xs">
              <span className="bg-gold-soft text-gold-text rounded-full px-2.5 py-0.5 font-semibold">{shop.receipt.status}</span>
              <span className="text-muted-foreground">{shop.receipt.placed(formatDublinDateTime(sentAt))}</span>
            </p>
            <h1 className="mt-3 text-3xl sm:text-4xl">{en.confirmation.thanks}</h1>
            <p className="text-muted-foreground mt-1.5 text-sm">{en.confirmation.thanksHint}</p>
            <p className="mt-3 text-sm">
              {en.confirmation.reference}:{" "}
              <span className="font-mono text-lg font-semibold tracking-wider" data-testid="reference">
                {request.reference}
              </span>
            </p>
            <p className="text-muted-foreground text-xs">{en.confirmation.referenceHint}</p>
          </div>
          <div className="sm:border-hairline sm:border-l sm:pl-6 sm:text-right">
            <p className="text-muted-foreground text-xs tracking-[0.18em] uppercase">{shop.receipt.totalLabel}</p>
            <p className="font-heading text-4xl font-semibold tabular-nums" data-figure>
              {formatEuro(request.indicativeTotal)}
            </p>
            <p className="text-muted-foreground text-xs">{methodTitle}</p>
          </div>
        </section>
        {request.placedWhileClosed && <p className="bg-warning text-warning-text mt-4 rounded-md border px-4 py-3 text-sm">{en.confirmation.placedClosed}</p>}

        <ActionTiles request={request} />

        <div className="mt-6 grid items-start gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
          <Journey branchName={branch?.name ?? request.branch} sentAt={sentAt} collection={collection} />

          <section className="bg-card rounded-2xl border p-5 sm:p-6" aria-labelledby="items-title">
            <p className="text-muted-foreground text-[0.6875rem] font-semibold tracking-[0.18em] uppercase">{shop.receipt.details}</p>
            <h2 id="items-title" className="mt-1 font-sans text-base font-semibold tracking-normal">
              {en.confirmation.items}
            </h2>
            <ul className="mt-4 flex flex-col gap-3">
              {request.lines.map((line, i) => (
                <li key={i} className="flex justify-between gap-3 text-sm">
                  <span>
                    {line.quantity} × {line.name}
                    {line.quantity > 1 && <span className="text-muted-foreground block text-xs tabular-nums">{en.cart.each(formatEuro(line.unitPrice))}</span>}
                  </span>
                  <span className="font-medium tabular-nums">{formatEuro(line.lineTotal)}</span>
                </li>
              ))}
            </ul>
            <div className="border-hairline mt-4 flex items-baseline justify-between border-t pt-4">
              <span className="text-sm font-semibold">{en.confirmation.indicativeTotal}</span>
              <span className="text-price-text text-2xl font-semibold tabular-nums">{formatEuro(request.indicativeTotal)}</span>
            </div>
            <p className="text-muted-foreground mt-2 text-xs">{en.confirmation.priceAsOf(formatDublinDateTime(new Date(request.spotAsOf)))}</p>
            <p className="text-muted-foreground mt-1 text-sm">{en.confirmation.indicativeNote}</p>
          </section>
        </div>

        <div className="mt-6 grid gap-6 md:grid-cols-2">
          <section className="bg-card rounded-2xl border p-5 sm:p-6" aria-labelledby="collection-title">
            <h2 id="collection-title" className="font-sans text-base font-semibold tracking-normal">
              {en.confirmation.collectionTitle}
            </h2>
            <dl className="mt-4 flex flex-col gap-3">
              <Detail label={en.confirmation.branch}>{branch ? `${branch.name}, ${branch.address}` : request.branch}</Detail>
              {collection && <Detail label={en.confirmation.estimatedCollection}>{formatLongDate(collection)}</Detail>}
            </dl>
            <p className="text-muted-foreground mt-3 text-sm">{en.confirmation.estimatedNote}</p>
          </section>

          <section className="bg-card rounded-2xl border p-5 sm:p-6" aria-labelledby="bank-title">
            <h2 id="bank-title" className="font-sans text-base font-semibold tracking-normal">
              {en.confirmation.bankTitle}
            </h2>
            <p className="text-muted-foreground mt-1 text-sm">{en.confirmation.bankHint}</p>
            {BANK_ACCOUNTS.map((account) => (
              <dl key={account.bank} className="mt-4 flex flex-col gap-3">
                <Detail label={en.confirmation.bank}>{account.bank}</Detail>
                <Detail label={en.confirmation.accountName}>{account.accountName}</Detail>
                <Detail label={en.confirmation.iban}>{account.iban}</Detail>
                <Detail label={en.confirmation.bic}>{account.bic}</Detail>
              </dl>
            ))}
            <dl className="border-hairline mt-4 flex flex-col gap-3 border-t pt-4">
              <Detail label={en.confirmation.paymentReference}>{request.reference}</Detail>
            </dl>
          </section>
        </div>

        <section className="bg-card mt-6 rounded-2xl border p-5 sm:p-6" aria-labelledby="steps-title">
          <h2 id="steps-title" className="font-sans text-base font-semibold tracking-normal">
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

        <p className="text-muted-foreground mt-8 flex flex-wrap items-center justify-center gap-x-2 text-sm print:hidden">
          {shop.receipt.needHelp}
          <Link to="/contact/" className="text-gold-text underline underline-offset-4">
            {shop.receipt.contact}
          </Link>
          <span aria-hidden="true">·</span>
          <Link to="/buy" className="underline underline-offset-4">
            {en.confirmation.backToStore}
          </Link>
        </p>
      </div>
    </StoreLayout>
  );
}
