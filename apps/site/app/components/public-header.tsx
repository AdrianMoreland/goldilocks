import { useEffect, useRef, useState, type RefObject } from "react";
import { Link, NavLink, useLocation } from "react-router";
import { Button } from "@goldilocks/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@goldilocks/ui/sheet";

import { COMPANY } from "../config/company";
import { FACTS } from "../config/facts";
import { en } from "../i18n/en";
import { useCartDrawer } from "../lib/cart";
import { BrandMark } from "./brand-mark";
import { ThemeToggle } from "./theme-toggle";

export interface NavChild {
  to: string;
  label: string;
}
export interface NavItem {
  to: string;
  label: string;
  /** A second level, at most. */
  children?: readonly NavChild[];
}

// Header groups, two levels at most: Buy, Sell, Storage, Learn and Company, plus Prices. Branch links come from the
// facts file so a branch is named once. Every route the old header linked to is still reachable from here.
export const NAV_ITEMS: readonly NavItem[] = [
  {
    to: "/buy/",
    label: "Buy",
    children: [
      { to: "/buy/", label: "All products" },
      { to: "/buy/gold/", label: "Gold" },
      { to: "/buy/silver/", label: "Silver" },
      { to: "/buy/platinum-palladium/", label: "Platinum and palladium" },
      { to: "/buy/copper/", label: "Copper" },
    ],
  },
  {
    to: "/sell-gold/",
    label: "Sell",
    children: [
      { to: "/sell-gold/", label: "Sell gold or silver" },
      { to: "/prices/", label: "Live prices" },
    ],
  },
  { to: "/safe-deposit-box/", label: "Storage" },
  {
    to: "/faq/",
    label: "Learn",
    children: [
      { to: "/faq/", label: "FAQ" },
      { to: "/how-to-buy/", label: "How to buy" },
      { to: "/vat-free-silver/", label: "VAT-free silver" },
      { to: "/news/", label: "News" },
    ],
  },
  {
    to: "/locations/",
    label: "Company",
    children: [
      { to: "/locations/", label: "All branches" },
      ...FACTS.branches.value.map((b) => ({ to: b.path, label: b.name })),
      { to: "/about/", label: "About" },
      { to: "/contact/", label: "Contact" },
    ],
  },
];

export function Logo() {
  return (
    <Link to="/" className="flex min-h-11 shrink-0 items-center gap-2.5" aria-label={`${COMPANY.name}, home`}>
      <BrandMark size={32} />
      <span className="font-heading text-[0.95rem] font-semibold tracking-[0.2em] whitespace-nowrap sm:text-[1.2rem] sm:tracking-[0.24em]">MERRION GOLD</span>
    </Link>
  );
}

/** Header link style: quiet ink, gold on hover and on the current page. */
const linkClass = ({ isActive }: { isActive: boolean }) => `text-sm font-medium hover:text-gold-text ${isActive ? "text-gold-text" : "text-foreground/85"}`;

/**
 * A top item with a second level (navbar-12 pattern): the label is a link; the chevron button, a hover or the
 * keyboard opens a rounded panel of links. Escape, a click outside or moving focus away closes it.
 */
function NavGroup({ item }: { item: NavItem }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);
  return (
    <div ref={ref} className="hover:bg-accent/60 relative flex items-center gap-0.5 rounded-md px-2.5 py-1.5" onPointerEnter={(e) => e.pointerType === "mouse" && setOpen(true)} onPointerLeave={(e) => e.pointerType === "mouse" && setOpen(false)} onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setOpen(false)}>
      <NavLink to={item.to} className={linkClass}>
        {item.label}
      </NavLink>
      <button type="button" aria-expanded={open} aria-label={`${item.label}: more`} onClick={() => setOpen((o) => !o)} className="hover:text-gold-text focus-visible:ring-ring/50 flex size-7 items-center justify-center rounded-md focus-visible:ring-[3px] focus-visible:outline-hidden">
        <svg aria-hidden="true" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className={open ? "rotate-180" : ""}>
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>
      {open && (
        <ul className="bg-popover text-popover-foreground border-hairline absolute top-full left-0 z-50 min-w-56 rounded-xl border p-1.5 shadow-xl shadow-black/5">
          {item.children!.map((child) => (
            <li key={child.to}>
              <NavLink to={child.to} onClick={() => setOpen(false)} className={(a) => `${linkClass(a)} hover:bg-accent block rounded-lg px-3 py-2`}>
                {child.label}
              </NavLink>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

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
 * always one tap away. Hidden while the header's own cart button is visible, and on the cart and checkout pages.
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
  // The cart and checkout pages show the order already; a floating button would only cover their cards.
  const { pathname } = useLocation();
  if (!show || pathname.startsWith("/cart") || pathname.startsWith("/checkout")) return null;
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

/**
 * The site header (navbar-12 pattern): logo, grouped dropdowns, the phone number, the day/night switch and one
 * primary button (the cart). Collapses into a sheet on a phone, with each group as an expandable list.
 */
export function PublicHeader({ cartCount = 0 }: PublicHeaderProps) {
  const drawer = useCartDrawer();
  const headerRef = useRef<HTMLElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  return (
    <>
    <header ref={headerRef} className="bg-background border-hairline flex items-center gap-3 border-b px-4 py-2 sm:gap-4 sm:px-6 lg:px-8 print:hidden">
      <Logo />
      <span aria-hidden="true" className="bg-hairline hidden h-5 w-px lg:block" />
      <nav aria-label="Main" className="hidden items-center gap-1 lg:flex">
        {NAV_ITEMS.map((item) => (item.children ? <NavGroup key={item.label} item={item} /> : <NavLink key={item.to} to={item.to} className={(a) => `${linkClass(a)} hover:bg-accent/60 rounded-md px-2.5 py-1.5`}>{item.label}</NavLink>))}
      </nav>
      <div className="ml-auto flex items-center gap-1 sm:gap-3">
        <a href={`tel:${COMPANY.phone.tel}`} className="text-foreground hidden text-sm font-medium tabular-nums hover:underline xl:inline">
          {COMPANY.phone.display}
        </a>
        <a href={COMPANY.whatsapp.href} className="text-foreground hidden text-sm hover:underline 2xl:inline">
          {en.header.whatsapp}
        </a>
        <ThemeToggle className="hidden sm:inline-flex" />
        <Button type="button" className="relative h-11 rounded-lg px-4 sm:h-9" aria-label={en.header.cartLabel(cartCount)} aria-haspopup="dialog" onClick={drawer.show}>
          <CartIcon />
          <span className="hidden sm:inline">{en.header.cartShort}</span>
          {/* The count bubble: hidden while the cart is empty; it pops each time the count changes. */}
          <CartCount count={cartCount} />
        </Button>
        <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
          <SheetTrigger asChild>
            <Button type="button" variant="outline" className="h-11 rounded-lg px-4 sm:h-9 lg:hidden" aria-label={en.header.openMenu}>
              {en.header.menu}
            </Button>
          </SheetTrigger>
          <SheetContent side="right" className="w-[min(22rem,100vw)] sm:max-w-sm">
            <SheetHeader>
              <SheetTitle>{en.header.menu}</SheetTitle>
            </SheetHeader>
            <nav aria-label="Mobile" className="flex flex-col overflow-y-auto px-4 pb-6">
              {NAV_ITEMS.map((item) =>
                item.children ? (
                  <details key={item.label} className="border-hairline group border-b">
                    <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between text-base font-medium">
                      {item.label}
                      <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="transition-transform group-open:rotate-180">
                        <path d="m6 9 6 6 6-6" />
                      </svg>
                    </summary>
                    <ul className="flex flex-col pb-2">
                      {item.children.map((child) => (
                        <li key={child.to}>
                          <NavLink to={child.to} onClick={() => setMenuOpen(false)} className={(a) => `${linkClass(a)} flex min-h-11 items-center pl-3`}>
                            {child.label}
                          </NavLink>
                        </li>
                      ))}
                    </ul>
                  </details>
                ) : (
                  <NavLink key={item.to} to={item.to} onClick={() => setMenuOpen(false)} className={(a) => `${linkClass(a)} border-hairline flex min-h-12 items-center border-b text-base`}>
                    {item.label}
                  </NavLink>
                ),
              )}
              <a href={`tel:${COMPANY.phone.tel}`} className="mt-4 flex min-h-11 items-center text-sm font-medium tabular-nums">
                {COMPANY.phone.display}
              </a>
              <a href={COMPANY.whatsapp.href} className="flex min-h-11 items-center text-sm">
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
