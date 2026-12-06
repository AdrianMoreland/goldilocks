import { FACTS, mapUrl, type HoursTable } from "../config/facts";
import type { BranchPageContent } from "../content/types";
import { LocationCards } from "./blocks/location-cards";
import { InfoHero } from "./info-page";
import { PageBody, PageFrame } from "./page-parts";

function Hours({ table }: { table: HoursTable }) {
  return (
    <section>
      <h2 className="text-xl">{table.label}</h2>
      <table className="mt-3 w-full text-sm">
        <caption className="sr-only">Opening hours, {table.label}</caption>
        <tbody>
          {table.rows.map((row) => (
            <tr key={row.days} className="border-hairline border-b last:border-b-0">
              <th scope="row" className="py-2 pr-4 text-left font-medium">
                {row.days}
              </th>
              <td className="py-2 text-right tabular-nums">{row.time}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {table.note && <p className="text-muted-foreground mt-2 text-xs">{table.note}</p>}
    </section>
  );
}

/**
 * A branch page: address, phone, WhatsApp, two labelled hours tables (Gold office, Merrion Vaults), a map link and
 * one primary action. Merrion Vaults appears once, as the label of the second table.
 */
export function BranchPage({ page }: { page: BranchPageContent }) {
  const phone = FACTS.phone.value;
  const whatsapp = FACTS.whatsapp.value;
  return (
    <PageFrame>
      <InfoHero eyebrow="Branch" h1={page.h1} intro={page.intro} action={page.primaryAction} />
      <PageBody className="grid gap-10 md:grid-cols-2">
        <section aria-labelledby="branch-contact">
          <h2 id="branch-contact" className="text-2xl">
            Find us
          </h2>
          <address className="mt-4 leading-7 not-italic">
            {page.address.map((line) => (
              <span key={line} className="block">
                {line}
              </span>
            ))}
          </address>
          <ul className="mt-4 space-y-2 text-base">
            <li>
              Phone:{" "}
              <a href={`tel:${phone.tel}`} className="text-gold-text font-medium underline underline-offset-4 tap">
                {phone.display}
              </a>
            </li>
            <li>
              WhatsApp:{" "}
              <a href={whatsapp.href} className="text-gold-text font-medium underline underline-offset-4 tap">
                {whatsapp.display}
              </a>
            </li>
            <li>
              <a href={mapUrl(page.address)} rel="noopener" className="text-gold-text font-medium underline underline-offset-4 tap">
                Open in maps
              </a>
            </li>
          </ul>
        </section>
        <div className="flex flex-col gap-8">
          <Hours table={page.hours.goldOffice} />
          <Hours table={page.hours.vaults} />
        </div>
      </PageBody>
      <LocationCards
        heading="Our other branches"
        contact={{ email: FACTS.email.value, action: { label: `Call ${phone.display}`, href: `tel:${phone.tel}` } }}
        hours={page.hours.goldOffice}
        locations={FACTS.branches.value.filter((b) => b.path !== page.path).map((b) => ({ name: b.name, address: b.address, to: b.path, directionsUrl: mapUrl(b.address) }))}
      />
    </PageFrame>
  );
}
