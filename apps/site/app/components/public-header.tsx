import { useEffect, useRef, useState, type RefObject } from "react";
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

/** A shopping cart (trolley with two wheels). */
function CartIcon({ size = 16 }: { size?: number }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="8" cy="21" r="1" />
      <circle cx="19" cy="21" r="1" />
      <path d="M2.05 2.05h2l2.66 12.42a2 2 0 0 0 2 1.58h9.78a2 2 0 0 0 1.95-1.57l1.65-7.43H5.12" />
    </svg>
  );
}

/** The count bubble: hidden while the cart is empty; it pops each time the count changes. */
function CartCount({ count }: { count: number }) {
  if (count <= 0) return null;
  return (
    <span key={count} aria-hidden="true" className="cart-pop bg-foreground text-background ring-background absolute -top-2 -right-2 flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-[0.6875rem] leading-none font-bold tabular-nums ring-2">
      {count > 99 ? "99+" : count}
    </span>
  );
}

/**
 * The cart button that floats in the bottom-right corner once the header has scrolled out of view, so the cart is
 * always one tap away. Hidden while the header's own cart button is visible.
 */
function FloatingCart({ count, headerRef, onOpen }: { count: number; headerRef: RefObject<HTMLElement | null>; onOpen: () => void }) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const el = headerRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([entry]) => setShow(!entry!.isIntersecting));
    io.observe(el);
    return () => io.disconnect();
  }, [headerRef]);
  if (!show) return null;
  return (
    <Button type="button" className="fixed right-4 bottom-4 z-40 size-14 rounded-full shadow-lg sm:right-6 sm:bottom-6 print:hidden" aria-label={en.header.cartLabel(count)} aria-haspopup="dialog" onClick={onOpen}>
      <CartIcon size={22} />
      <CartCount count={count} />
    </Button>
  );
}

export interface PublicHeaderProps {
  /** Items in the cart. */
  cartCount?: number;
}

/** The site header: logo, the six sections, the phone number and the cart. Collapses into a sheet on a phone. */
export function PublicHeader({ cartCount = 0 }: PublicHeaderProps) {
  const drawer = useCartDrawer();
  const headerRef = useRef<HTMLElement>(null);
  return (
    <>
    <header ref={headerRef} className="bg-background flex items-center gap-3 border-b px-4 py-4 sm:gap-6 sm:px-6 lg:px-8 print:hidden">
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
          <CartIcon />
          <span className="hidden sm:inline">{en.header.cartShort}</span>
          {/* The count bubble: hidden while the cart is empty; it pops each time the count changes. */}
          <CartCount count={cartCount} />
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
    <FloatingCart count={cartCount} headerRef={headerRef} onOpen={drawer.show} />
    </>
  );
}
