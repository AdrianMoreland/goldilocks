import { Link, useLocation } from "react-router";

import { COMPANY } from "../config/company";
import { FACTS } from "../config/facts";
import { useCatalog } from "../lib/catalog";
import { useTheme } from "../lib/theme";
import { NewsletterCta } from "./blocks/newsletter-cta";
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

/** Price status for the pill: live while the feed is fresh, delayed when it is stale. Says "checking" while it loads. */
function StatusPill() {
  const catalog = useCatalog();
  const state = catalog.loading ? "checking" : catalog.state === "stale" ? "delayed" : "live";
  const dot = state === "live" ? "bg-emerald-500" : state === "delayed" ? "bg-amber-500" : "bg-muted-foreground";
  return (
    <p role="status" className="border-hairline bg-background inline-flex min-h-8 w-fit items-center gap-2 rounded-full border px-3 text-xs font-medium">
      <span aria-hidden="true" className={`size-2 rounded-full ${dot}`} />
      Prices {state}
    </p>
  );
}

/** Day or night as a two-way switch (pressed = current). Follows the class on <html>, like the header toggle. */
function ThemeSwitch() {
  const [theme, setTheme] = useTheme();
  const opts = [
    { value: "light", label: "Day" },
    { value: "dark", label: "Night" },
  ] as const;
  return (
    <div role="group" aria-label="Theme" className="border-hairline bg-background inline-flex rounded-full border p-0.5">
      {opts.map((o) => (
        <button key={o.value} type="button" aria-pressed={theme === o.value} onClick={() => setTheme(o.value)} className={`focus-visible:ring-ring/50 min-h-11 rounded-full px-4 text-xs font-medium focus-visible:ring-[3px] focus-visible:outline-hidden sm:min-h-8 ${theme === o.value ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground"}`}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

/**
 * The site footer (devl mega-footer pattern): brand and contact, link columns, gold office hours, a compact
 * newsletter sign-up, then a base row with company details, the price status pill and the day/night switch. The
 * Merrion Vaults link shows on the home page only, so no page mentions Merrion Vaults more than once.
 */
export function PublicFooter() {
  const { pathname } = useLocation();
  const showVaults = pathname === "/";
  const phone = FACTS.phone.value;
  const whatsapp = FACTS.whatsapp.value;
  const hours = FACTS.hours.goldOffice.value;
  const company = FACTS.company.value;
  return (
    <footer className="bg-panel border-hairline border-t px-4 py-12 sm:px-6 lg:px-8 xl:px-20 print:hidden">
      <div className="mx-auto grid max-w-[1312px] gap-10 sm:grid-cols-2 lg:grid-cols-[1.3fr_1fr_1fr_1fr_1.2fr]">
        <div className="flex flex-col gap-3 sm:col-span-2 lg:col-span-1">
          <Logo />
          <p className="text-muted-foreground text-sm">
            Call{" "}
            <a href={`tel:${phone.tel}`} className="text-foreground inline-flex min-h-11 items-center tabular-nums hover:underline sm:min-h-0">
              {phone.display}
            </a>{" "}
            or WhatsApp{" "}
            <a href={whatsapp.href} className="text-foreground inline-flex min-h-11 items-center tabular-nums hover:underline sm:min-h-0">
              {whatsapp.display}
            </a>
            .
          </p>
          <p className="text-muted-foreground text-sm">
            <a href={`mailto:${FACTS.email.value}`} className="text-foreground inline-flex min-h-11 items-center hover:underline sm:min-h-0">
              {FACTS.email.value}
            </a>
          </p>
        </div>
        {COLUMNS.map((column) => (
          <nav key={column.title} aria-label={column.title} className="flex flex-col gap-1">
            <p className="text-muted-foreground mb-1 text-xs font-semibold tracking-widest uppercase">{column.title}</p>
            {column.links.map((link) => (
              <Link key={link.to} to={link.to} className="hover:text-gold-text flex min-h-11 w-fit items-center text-sm sm:min-h-8">
                {link.label}
              </Link>
            ))}
            {column.title === "Company" && showVaults && (
              <a href={COMPANY.vaultsUrl} className="hover:text-gold-text flex min-h-11 w-fit items-center text-sm sm:min-h-8" rel="noopener">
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
      {/* The home page has its own sign-up panel, so the footer form shows on every other page. */}
      {pathname !== "/" && (
        <div className="border-hairline mx-auto mt-10 max-w-[1312px] border-t pt-8">
          <div className="max-w-md">
            <NewsletterCta variant="compact" headingLevel={3} heading="Newsletter" text="Market updates and news from Merrion Gold by email." successText="Your email app should have opened with your sign-up request. Send it and we will add you to the list." />
          </div>
        </div>
      )}
      <div className="border-hairline mx-auto mt-8 flex max-w-[1312px] flex-col gap-4 border-t pt-6 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-muted-foreground text-xs">
          {company.legalName} · Company number {company.companyNumber} · LEI {company.lei}
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <StatusPill />
          <ThemeSwitch />
        </div>
      </div>
    </footer>
  );
}
