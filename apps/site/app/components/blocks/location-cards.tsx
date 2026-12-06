import type { ReactNode } from "react";
import { Link } from "react-router";
import { Button } from "@goldilocks/ui/button";

import type { HoursTable } from "../../config/facts";
import { ArrowRight, Clock, Mail } from "../icons";

export interface LocationCard {
  name: string;
  /** Address lines, ending with the postcode. */
  address: readonly string[];
  /** The branch page. */
  to?: string;
  /** A map search for directions. */
  directionsUrl: string;
}

export interface LocationCardsProps {
  eyebrow?: string;
  heading: string;
  description?: ReactNode;
  locations: readonly LocationCard[];
  /** Hours are published once for every branch, so they are passed once and shown in each column. */
  hours?: HoursTable;
  /** The line above the columns: an email link and one button. */
  contact?: { email?: string; action?: { label: string; href: string } };
}

/**
 * Locations (reui contact-4): eyebrow, heading and short text, a contact row (email and one button), a hairline,
 * then one column per branch with the name, address, an hours row with a clock and a "Get directions" link.
 * Columns are divided by hairlines and stack on a phone.
 */
export function LocationCards({ eyebrow = "Branches", heading, description, locations, hours, contact }: LocationCardsProps) {
  const hoursRow = hours?.rows[0];
  return (
    <section aria-labelledby="locations" className="px-4 py-12 sm:px-6 sm:py-16 lg:px-8 xl:px-20">
      <div className="mx-auto max-w-[1312px]">
        <p className="text-muted-foreground text-xs font-semibold tracking-widest uppercase">{eyebrow}</p>
        <h2 id="locations" className="mt-3 text-3xl sm:text-4xl">
          {heading}
        </h2>
        {description && <div className="text-muted-foreground mt-3 max-w-xl text-base leading-7">{description}</div>}
        {contact && (
          <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-3">
            {contact.email && (
              <a href={`mailto:${contact.email}`} className="focus-visible:ring-ring/50 inline-flex min-h-11 items-center gap-2 text-sm font-medium hover:underline focus-visible:ring-[3px] focus-visible:outline-hidden">
                <Mail className="text-muted-foreground" />
                {contact.email}
              </a>
            )}
            {contact.action && (
              <Button asChild className="h-11 rounded-lg px-5">
                <a href={contact.action.href}>
                  {contact.action.label}
                  <ArrowRight />
                </a>
              </Button>
            )}
          </div>
        )}
        <ul className="border-hairline mt-10 grid border-t pt-10 md:grid-cols-3">
          {locations.map((loc) => (
            <li key={loc.name} className="border-hairline py-6 first:pt-0 max-md:border-b max-md:last:border-b-0 md:border-l md:px-8 md:py-0 md:first:border-l-0 md:first:ps-0">
              <h3 className="text-xl">
                {loc.to ? (
                  <Link to={loc.to} className="hover:text-gold-text tap">
                    {loc.name}
                  </Link>
                ) : (
                  loc.name
                )}
              </h3>
              <address className="text-muted-foreground mt-4 text-sm leading-6 not-italic">
                {loc.address.map((line) => (
                  <span key={line} className="block">
                    {line}
                  </span>
                ))}
              </address>
              {hoursRow && (
                <p className="text-muted-foreground mt-4 flex items-start gap-2 text-sm">
                  <Clock className="mt-0.5 shrink-0" />
                  <span>
                    <span className="text-foreground">{hours!.label}</span> · {hoursRow.days}, <span className="tabular-nums">{hoursRow.time}</span>
                  </span>
                </p>
              )}
              <a href={loc.directionsUrl} rel="noopener" className="focus-visible:ring-ring/50 mt-2 inline-flex min-h-11 items-center gap-1.5 text-sm font-medium hover:underline focus-visible:ring-[3px] focus-visible:outline-hidden">
                Get directions
                <span className="sr-only"> to {loc.name}</span>
                <ArrowRight />
              </a>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
