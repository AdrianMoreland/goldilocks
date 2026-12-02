import { Link, NavLink } from "react-router";
import { Button } from "@goldilocks/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@goldilocks/ui/sheet";

import { COMPANY } from "../config/company";
import { en } from "../i18n/en";
import { useCartDrawer } from "../lib/cart";
import { BrandMark } from "./brand-mark";
import { ThemeToggle } from "./theme-toggle";

export const NAV_ITEMS = [
  { to: "/buy/", label: "Buy" },
  { to: "/sell-gold/", label: "Sell" },
  { to: "/prices/", label: "Prices" },
  { to: "/safe-deposit-box/", label: "Storage" },
  { to: "/learn/", label: "Learn" },
  { to: "/locations/", label: "Branches" },
] as const;

export function Logo() {
  return (
    <Link to="/" className="flex shrink-0 items-center gap-2.5" aria-label={`${COMPANY.name}, home`}>
      <BrandMark size={32} />
      <span className="font-heading text-[0.95rem] font-semibold tracking-[0.2em] whitespace-nowrap sm:text-[1.2rem] sm:tracking-[0.24em]">MERRION GOLD</span>
    </Link>
  );
}

const linkClass = ({ isActive }: { isActive: boolean }) => `text-[0.9375rem] font-medium hover:text-gold-text ${isActive ? "text-gold-text" : ""}`;

export interface PublicHeaderProps {
  /** Items in the cart. */
  cartCount?: number;
}

/** The site header: logo, the six sections, the phone number and the cart. Collapses into a sheet on a phone. */
export function PublicHeader({ cartCount = 0 }: PublicHeaderProps) {
  const drawer = useCartDrawer();
  return (
    <header className="bg-background flex items-center gap-3 border-b px-4 py-4 sm:gap-6 sm:px-6 lg:px-8 print:hidden">
      <Logo />
      <nav aria-label="Main" className="hidden items-center gap-7 md:flex">
        {NAV_ITEMS.map((item) => (
          <NavLink key={item.to} to={item.to} className={linkClass}>
            {item.label}
          </NavLink>
        ))}
      </nav>
      <div className="ml-auto flex items-center gap-2 sm:gap-4">
        <a href={`tel:${COMPANY.phone.tel}`} className="text-muted-foreground hidden text-sm hover:underline lg:inline">
          {COMPANY.phone.display}
        </a>
        <a href={COMPANY.whatsapp.href} className="text-muted-foreground hidden text-sm hover:underline xl:inline">
          {en.header.whatsapp}
        </a>
        <ThemeToggle />
        <Button type="button" size="sm" className="relative" aria-label={en.header.cartLabel(cartCount)} aria-haspopup="dialog" onClick={drawer.show}>
          <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M6 7h12l-1 13H7L6 7Z" />
            <path d="M9 7a3 3 0 0 1 6 0" />
          </svg>
          <span className="hidden sm:inline">{en.header.cartShort}</span>
          {/* The count bubble: hidden while the cart is empty; it pops each time the count changes. */}
          {cartCount > 0 && (
            <span key={cartCount} aria-hidden="true" className="cart-pop bg-foreground text-background ring-background absolute -top-2 -right-2 flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-[0.6875rem] leading-none font-bold tabular-nums ring-2">
              {cartCount > 99 ? "99+" : cartCount}
            </span>
          )}
        </Button>
        <Sheet>
          <SheetTrigger asChild>
            <Button type="button" variant="outline" size="sm" className="md:hidden" aria-label={en.header.openMenu}>
              {en.header.menu}
            </Button>
          </SheetTrigger>
          <SheetContent side="right">
            <SheetHeader>
              <SheetTitle>{en.header.menu}</SheetTitle>
            </SheetHeader>
            <nav aria-label="Mobile" className="flex flex-col gap-4 px-4">
              {NAV_ITEMS.map((item) => (
                <NavLink key={item.to} to={item.to} className={linkClass}>
                  {item.label}
                </NavLink>
              ))}
              <a href={`tel:${COMPANY.phone.tel}`} className="text-muted-foreground text-sm">
                {COMPANY.phone.display}
              </a>
              <a href={COMPANY.whatsapp.href} className="text-muted-foreground text-sm">
                {en.header.whatsapp} {COMPANY.whatsapp.display}
              </a>
            </nav>
          </SheetContent>
        </Sheet>
      </div>
    </header>
  );
}
