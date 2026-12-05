import { useId, useState } from "react";

import { FACTS } from "../../config/facts";
import { formatCents } from "../../lib/sell-estimate";
import { focusRing } from "./controls";

const WHEN = ["Today", "Tomorrow", "Later this week", "Next week"] as const;

const select = `${focusRing} bg-card border-hairline h-11 w-full rounded-xl border px-3 text-sm`;

/**
 * The visit pass that appears under the statement on Book: a ticket with a reference, the item count and the estimate,
 * a torn edge, then a branch and a time. Nothing is sent from here (there is no way to take a sell booking yet):
 * Confirm visit shows how to confirm by phone or WhatsApp, with this reference.
 */
export function VisitPass({ reference, count, totalCents, hasTotal }: { reference: string; count: number; totalCents: number; hasTotal: boolean }) {
  const uid = useId();
  const branches = FACTS.branches.value;
  const [branch, setBranch] = useState(branches[0]?.slug ?? "");
  const [when, setWhen] = useState<(typeof WHEN)[number]>("Today");
  const [confirmed, setConfirmed] = useState(false);
  const phone = FACTS.phone.value;
  const branchName = branches.find((b) => b.slug === branch)?.name ?? "";
  const amount = hasTotal ? formatCents(totalCents) : "price on request";
  const message = `Hello, my visit pass is ${reference}: ${count} ${count === 1 ? "item" : "items"}, estimate ${amount}. I would like to visit ${branchName}. When: ${when.toLowerCase()}.`;
  const action = `${focusRing} border-hairline bg-card hover:bg-accent inline-flex min-h-11 flex-1 items-center justify-center rounded-xl border px-3 text-sm font-medium transition-colors`;
  return (
    <section aria-label="Visit pass" className="sell-pass bg-card border-hairline relative mt-5 overflow-hidden rounded-[18px] border">
      <div className="flex items-start justify-between gap-4 p-5 pb-6">
        <div className="min-w-0">
          <p className="text-muted-foreground text-xs font-semibold tracking-widest uppercase">Visit pass · show at the branch</p>
          <p className="mt-2 text-lg font-semibold tracking-wider tabular-nums">{reference}</p>
          <p className="text-muted-foreground mt-1 text-sm">
            {count} {count === 1 ? "item" : "items"} · valid today
          </p>
        </div>
        <p className="font-heading text-right text-2xl tabular-nums sm:text-3xl">{hasTotal ? formatCents(totalCents) : <span className="text-muted-foreground text-base">On request</span>}</p>
      </div>
      {/* The tear: a dashed line with a half-circle notch cut in each side. */}
      <div aria-hidden="true" className="relative h-0">
        <span className="border-hairline absolute inset-x-5 top-0 border-t-2 border-dashed" />
        <span className="bg-background border-hairline absolute top-0 -left-3 size-6 -translate-y-1/2 rounded-full border" />
        <span className="bg-background border-hairline absolute top-0 -right-3 size-6 -translate-y-1/2 rounded-full border" />
      </div>
      <div className="grid gap-4 p-5 pt-6 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${uid}-branch`} className="text-sm font-medium">
            Branch
          </label>
          <select id={`${uid}-branch`} className={select} value={branch} onChange={(e) => setBranch(e.target.value)}>
            {branches.map((b) => (
              <option key={b.slug} value={b.slug}>
                {b.name}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${uid}-when`} className="text-sm font-medium">
            When
          </label>
          <select id={`${uid}-when`} className={select} value={when} onChange={(e) => setWhen(e.target.value as (typeof WHEN)[number])}>
            {WHEN.map((w) => (
              <option key={w}>{w}</option>
            ))}
          </select>
        </div>
        <button type="button" onClick={() => setConfirmed(true)} className={`${focusRing} bg-inverse text-inverse-foreground min-h-12 rounded-xl px-4 font-semibold transition-opacity hover:opacity-90 sm:col-span-2`}>
          Confirm visit
        </button>
        {confirmed && (
          <p role="status" className="bg-gold-soft text-foreground rounded-xl px-4 py-3 text-sm leading-6 sm:col-span-2">
            Nothing has been sent. To confirm, call us or message us on WhatsApp and quote <strong className="tabular-nums">{reference}</strong>. Bring your items and photo ID.
          </p>
        )}
        <div className="flex gap-2 sm:col-span-2">
          <a href={`tel:${phone.tel}`} className={action}>
            Call {phone.display}
          </a>
          <a href={`${FACTS.whatsapp.value.href}?text=${encodeURIComponent(message)}`} className={action}>
            WhatsApp
          </a>
        </div>
      </div>
    </section>
  );
}
