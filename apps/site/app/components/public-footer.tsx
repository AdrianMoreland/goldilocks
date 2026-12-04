import { Link, useLocation } from "react-router";

import { COMPANY } from "../config/company";
import { FACTS } from "../config/facts";
import { Logo } from "./public-header";

const COLUMNS = [
  {
    title: "Buy and sell",
    links: [
      { to: "/buy/", label: "Buy" },
      { to: "/sell-gold/", label: "Sell gold" },
      { to: "/prices/", label: "Prices" },
      { to: "/how-to-buy/", label: "How to buy" },
      { to: "/vat-free-silver/", label: "VAT-free silver" },
      { to: "/locations/", label: "Branches" },
    ],
  },
  {
    title: "Company",
    links: [
      { to: "/about/", label: "About" },
      { to: "/about/press/", label: "Press" },
      { to: "/contact/", label: "Contact" },
      { to: "/faq/", label: "FAQ" },
      { to: "/news/", label: "News" },
    ],
  },
  {
    title: "Legal",
    links: [
      { to: "/terms-and-conditions/", label: "Terms" },
      { to: "/privacy-policy/", label: "Privacy" },
      { to: "/cookie-policy/", label: "Cookies" },
    ],
  },
] as const;

/** The site footer: shop, company and legal links, gold office hours and company details. The Merrion Vaults link shows on the home page only, so no page mentions Merrion Vaults more than once. */
export function PublicFooter() {
  const { pathname } = useLocation();
  const showVaults = pathname === "/";
  const phone = FACTS.phone.value;
  const whatsapp = FACTS.whatsapp.value;
  const hours = FACTS.hours.goldOffice.value;
  const company = FACTS.company.value;
  return (
    <footer className="bg-card border-t px-4 py-12 sm:px-6 lg:px-8 xl:px-20 print:hidden">
      <div className="mx-auto grid max-w-[1312px] gap-10 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr_1.2fr]">
        <div className="flex flex-col gap-3 sm:col-span-2 lg:col-span-1">
          <Logo />
          <p className="text-muted-foreground text-sm">
            Call{" "}
            <a href={`tel:${phone.tel}`} className="text-foreground tabular-nums hover:underline">
              {phone.display}
            </a>{" "}
            or WhatsApp{" "}
            <a href={whatsapp.href} className="text-foreground tabular-nums hover:underline">
              {whatsapp.display}
            </a>
            .
          </p>
          <p className="text-muted-foreground text-sm">
            <a href={`mailto:${FACTS.email.value}`} className="text-foreground hover:underline">
              {FACTS.email.value}
            </a>
          </p>
        </div>
        {COLUMNS.map((column) => (
          <nav key={column.title} aria-label={column.title} className="flex flex-col gap-2">
            <p className="text-muted-foreground mb-1 text-xs font-semibold tracking-widest uppercase">{column.title}</p>
            {column.links.map((link) => (
              <Link key={link.to} to={link.to} className="hover:text-gold-text w-fit py-0.5 text-sm">
                {link.label}
              </Link>
            ))}
            {column.title === "Company" && showVaults && (
              <a href={COMPANY.vaultsUrl} className="hover:text-gold-text w-fit py-0.5 text-sm" rel="noopener">
                Merrion Vaults
              </a>
            )}
          </nav>
        ))}
        <section aria-label="Gold office hours" className="flex flex-col gap-1 text-sm">
          <p className="text-muted-foreground mb-1 text-xs font-semibold tracking-widest uppercase">{hours.label} hours</p>
          {hours.rows.map((row) => (
            <p key={row.days}>
              {row.days}: <span className="tabular-nums">{row.time}</span>
            </p>
          ))}
          {hours.note && <p className="text-muted-foreground text-xs">{hours.note}</p>}
        </section>
      </div>
      <p className="text-muted-foreground mx-auto mt-10 max-w-[1312px] text-xs">
        {company.legalName} · Company number {company.companyNumber} · LEI {company.lei}
      </p>
    </footer>
  );
}
