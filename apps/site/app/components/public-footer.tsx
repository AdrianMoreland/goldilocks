import { Link, useLocation } from "react-router";

import { COMPANY } from "../config/company";
import { FACTS } from "../config/facts";
import { useCatalog } from "../lib/catalog";
import { useTheme } from "../lib/theme";
import { Moon, Sun } from "./icons";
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

/** Price status pill (mega-footer status pill): a dot, a pulse while live, and a link to the prices page. */
function StatusPill() {
  const catalog = useCatalog();
  const state = catalog.loading ? "checking" : catalog.state === "stale" ? "delayed" : "live";
  const dot = state === "live" ? "bg-emerald-500" : state === "delayed" ? "bg-amber-500" : "bg-muted-foreground";
  const ring = state === "live" ? "bg-emerald-500/40" : "bg-amber-500/40";
  return (
    <Link to="/prices/" className="bg-background hover:bg-accent focus-visible:ring-ring/50 inline-flex min-h-11 w-fit items-center gap-2 rounded-full border py-1 ps-2.5 pe-3 text-xs transition-colors focus-visible:ring-[3px] focus-visible:outline-hidden sm:min-h-8">
      <span aria-hidden="true" className="relative flex size-2">
        {state !== "checking" && <span className={`absolute inset-0 rounded-full motion-safe:animate-ping [animation-duration:2.4s] ${ring}`} />}
        <span className={`relative size-2 rounded-full ${dot}`} />
      </span>
      Prices {state}
    </Link>
  );
}

/** Day or night as a two-button radio group with icons (mega-footer theme switch); arrow keys move between them. */
function ThemeSwitch() {
  const [theme, setTheme] = useTheme();
  const opts = [
    { value: "light", label: "Day theme", icon: Sun },
    { value: "dark", label: "Night theme", icon: Moon },
  ] as const;
  return (
    <div role="radiogroup" aria-label="Theme" className="bg-muted flex rounded-full border p-0.5">
      {opts.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={theme === o.value}
          aria-label={o.label}
          title={o.label}
          tabIndex={theme === o.value ? 0 : -1}
          onClick={() => setTheme(o.value)}
          onKeyDown={(e) => {
            if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
            e.preventDefault();
            setTheme(theme === "light" ? "dark" : "light");
            (e.currentTarget.parentElement?.children[theme === "light" ? 1 : 0] as HTMLElement | undefined)?.focus();
          }}
          className={`focus-visible:ring-ring/50 flex size-11 items-center justify-center rounded-full transition-colors focus-visible:ring-2 focus-visible:outline-hidden sm:size-8 ${theme === o.value ? "bg-background text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground"}`}
        >
          <o.icon size={14} />
        </button>
      ))}
    </div>
  );
}

const linkClass = "text-muted-foreground hover:text-foreground focus-visible:ring-ring/50 tap flex min-h-11 w-fit items-center rounded-sm text-sm transition-colors focus-visible:ring-2 focus-visible:outline-hidden sm:min-h-8";

/**
 * The site footer (devl mega-footer): brand, contact and sign-up on the left; link columns and the gold office hours
 * on the right; an oversized wordmark fading into the floor; then a base row with the prices status pill, the
 * company details and the day/night switch. The Merrion Vaults link and the sign-up show where they did before:
 * Vaults on the home page only (so no page mentions it twice); the sign-up everywhere except home, which has its own.
 */
export function PublicFooter() {
  const { pathname } = useLocation();
  const isHome = pathname === "/";
  const phone = FACTS.phone.value;
  const whatsapp = FACTS.whatsapp.value;
  const hours = FACTS.hours.goldOffice.value;
  const company = FACTS.company.value;
  return (
    <footer className="bg-background overflow-hidden px-4 sm:px-6 lg:px-8 xl:px-20 print:hidden">
      <div className="mx-auto max-w-[1312px]">
        <div className="border-hairline grid gap-12 border-t pt-12 sm:pt-16 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,2fr)] lg:gap-16">
          <div>
            <Logo />
            <p className="text-muted-foreground mt-3 max-w-xs text-sm leading-relaxed">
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
            <p className="mt-1 text-sm">
              <a href={`mailto:${FACTS.email.value}`} className="text-foreground inline-flex min-h-11 items-center hover:underline sm:min-h-8">
                {FACTS.email.value}
              </a>
            </p>
            {!isHome && (
              <div className="mt-6 max-w-xs">
                <NewsletterCta variant="compact" headingLevel={3} heading="Newsletter" text="Market updates and news from Merrion Gold by email." successText="Your email app should have opened with your sign-up request. Send it and we will add you to the list." />
              </div>
            )}
          </div>
          <div className="grid grid-cols-2 gap-x-6 gap-y-10 sm:grid-cols-4">
            {COLUMNS.map((column) => (
              <nav key={column.title} aria-label={column.title}>
                <h3 className="text-sm font-medium">{column.title}</h3>
                <ul className="mt-3 flex flex-col">
                  {column.links.map((link) => (
                    <li key={link.to}>
                      <Link to={link.to} className={linkClass}>
                        {link.label}
                      </Link>
                    </li>
                  ))}
                  {column.title === "Company" && isHome && (
                    <li>
                      <a href={COMPANY.vaultsUrl} className={linkClass} rel="noopener">
                        Merrion Vaults
                      </a>
                    </li>
                  )}
                </ul>
              </nav>
            ))}
            <section aria-label="Gold office hours" className="text-sm">
              <h3 className="text-sm font-medium">{hours.label} hours</h3>
              <div className="text-muted-foreground mt-3 flex flex-col gap-1">
                {hours.rows.map((row) => (
                  <p key={row.days}>
                    {row.days}: <span className="text-foreground tabular-nums">{row.time}</span>
                  </p>
                ))}
                {hours.note && <p className="text-xs">{hours.note}</p>}
              </div>
            </section>
          </div>
        </div>

        {/* The wordmark: huge, hollow-looking, fading into the floor. Decorative; the logo above names the company. */}
        <div aria-hidden="true" className="pointer-events-none mt-10 overflow-hidden select-none sm:mt-14">
          <p className="font-heading from-foreground/14 via-foreground/6 to-foreground/0 bg-linear-to-b bg-clip-text text-center text-[clamp(2.5rem,11.5vw,10rem)] leading-[0.85] font-semibold tracking-[-0.04em] whitespace-nowrap text-transparent">merrion gold</p>
        </div>

        <div className="border-hairline relative flex flex-col gap-5 border-t py-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-5">
            <StatusPill />
            <p className="text-muted-foreground text-xs">
              {company.legalName} · Company number {company.companyNumber} · LEI {company.lei}
            </p>
          </div>
          <ThemeSwitch />
        </div>
      </div>
    </footer>
  );
}
