import { Link } from "react-router";

import type { HoursTable } from "../../config/facts";

export interface LocationCard {
  name: string;
  /** Address lines, ending with the postcode. */
  address: readonly string[];
  /** The branch page. */
  to?: string;
  /** A map search for directions. */
  directionsUrl: string;
}

/**
 * One card per branch (reui contact-4 pattern): name, address, opening hours and a directions link. Hours are
 * published once for every branch, so they are passed in once and shown on each card.
 */
export function LocationCards({ heading, locations, hours, phone }: { heading: string; locations: readonly LocationCard[]; hours?: HoursTable; phone?: { display: string; tel: string } }) {
  return (
    <section aria-labelledby="locations" className="px-4 py-12 sm:px-6 sm:py-16 lg:px-8 xl:px-20">
      <div className="mx-auto max-w-[1312px]">
        <h2 id="locations" className="text-3xl sm:text-4xl">
          {heading}
        </h2>
        <ul className="mt-8 grid gap-4 md:grid-cols-3">
          {locations.map((loc) => (
            <li key={loc.name} className="bg-card border-hairline flex flex-col rounded-2xl border p-6">
              <h3 className="text-lg">{loc.to ? <Link to={loc.to} className="hover:text-gold-text">{loc.name}</Link> : loc.name}</h3>
              <address className="text-muted-foreground mt-3 text-sm leading-6 not-italic">
                {loc.address.map((line) => (
                  <span key={line} className="block">
                    {line}
                  </span>
                ))}
              </address>
              {hours && (
                <dl className="border-hairline mt-4 border-t pt-4 text-sm">
                  <dt className="text-muted-foreground mb-1 text-xs font-semibold tracking-widest uppercase">{hours.label}</dt>
                  {hours.rows.map((row) => (
                    <dd key={row.days}>
                      {row.days}: <span className="tabular-nums">{row.time}</span>
                    </dd>
                  ))}
                </dl>
              )}
              <div className="mt-auto flex flex-wrap gap-x-5 pt-4">
                <a href={loc.directionsUrl} rel="noopener" className="text-gold-text focus-visible:ring-ring/50 inline-flex min-h-11 items-center text-sm font-medium underline underline-offset-4 focus-visible:ring-[3px] focus-visible:outline-hidden">
                  Get directions<span className="sr-only"> to {loc.name}</span>
                </a>
                {phone && (
                  <a href={`tel:${phone.tel}`} className="focus-visible:ring-ring/50 inline-flex min-h-11 items-center text-sm font-medium tabular-nums hover:underline focus-visible:ring-[3px] focus-visible:outline-hidden">
                    {phone.display}
                  </a>
                )}
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
