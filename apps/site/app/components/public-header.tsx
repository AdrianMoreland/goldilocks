import { useEffect, useRef, useState, type RefObject } from "react";
import { Link, NavLink } from "react-router";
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

// Six top items, two levels. Branch links come from the facts file so a branch is named once.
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
  { to: "/sell-gold/", label: "Sell" },
  { to: "/prices/", label: "Prices" },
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
    label: "Branches",
    children: FACTS.branches.value.map((b) => ({ to: b.path, label: b.name })),
  },
];

export function Logo() {
  return (
    <Link to="/" className="flex shrink-0 items-center gap-2.5" aria-label={`${COMPANY.name}, home`}>
      <BrandMark size={32} />
      <span className="font-heading text-[0.95rem] font-semibold tracking-[0.2em] whitespace-nowrap sm:text-[1.2rem] sm:tracking-[0.24em]">MERRION GOLD</span>
    </Link>
  );
}

const linkClass = ({ isActive }: { isActive: boolean }) => `text-[0.9375rem] font-medium hover:text-gold-text ${isActive ? "text-gold-text" : ""}`;

/** A top item with a second level: the label is a link; the chevron button opens the list (Escape or a click outside closes it). */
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
    <div ref={ref} className="relative flex items-center gap-0.5" onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setOpen(false)}>
      <NavLink to={item.to} className={linkClass}>
        {item.label}
      </NavLink>
      <button type="button" aria-expanded={open} aria-label={`${item.label}: more`} onClick={() => setOpen((o) => !o)} className="hover:text-gold-text focus-visible:ring-ring/50 flex size-6 items-center justify-center rounded-sm focus-visible:ring-[3px] focus-visible:outline-hidden">
        <svg aria-hidden="true" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className={open ? "rotate-180" : ""}>
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>
      {open && (
        <ul className="bg-popover text-popover-foreground absolute top-full left-0 z-50 mt-2 min-w-52 rounded-md border py-1 shadow-lg">
          {item.children!.map((child) => (
            <li key={child.to}>
              <NavLink to={child.to} onClick={() => setOpen(false)} className={(a) => `${linkClass(a)} hover:bg-accent block px-4 py-2`}>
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
      <nav aria-label="Main" className="hidden items-center gap-6 md:flex">
        {NAV_ITEMS.map((item) => (item.children ? <NavGroup key={item.to} item={item} /> : <NavLink key={item.to} to={item.to} className={linkClass}>{item.label}</NavLink>))}
      </nav>
      <div className="ml-auto flex items-center gap-2 sm:gap-4">
        <a href={`tel:${COMPANY.phone.tel}`} className="text-foreground hidden text-sm font-medium tabular-nums hover:underline lg:inline">
          {COMPANY.phone.display}
        </a>
        <a href={COMPANY.whatsapp.href} className="text-foreground hidden text-sm hover:underline xl:inline">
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
            <nav aria-label="Mobile" className="flex flex-col gap-4 overflow-y-auto px-4 pb-6">
              {NAV_ITEMS.map((item) => (
                <div key={item.to} className="flex flex-col gap-2">
                  <NavLink to={item.to} className={({ isActive }) => `${linkClass({ isActive })} text-base`}>
                    {item.label}
                  </NavLink>
                  {item.children && (
                    <ul className="border-border ml-1 flex flex-col gap-2 border-l pl-4">
                      {item.children.map((child) => (
                        <li key={child.to}>
                          <NavLink to={child.to} className={linkClass}>
                            {child.label}
                          </NavLink>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ))}
              <a href={`tel:${COMPANY.phone.tel}`} className="text-sm font-medium tabular-nums">
                {COMPANY.phone.display}
              </a>
              <a href={COMPANY.whatsapp.href} className="text-sm">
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
