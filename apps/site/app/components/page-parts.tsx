import { Link } from "react-router";
import { Button } from "@goldilocks/ui/button";

import type { PageAction } from "../content/types";
import { StoreLayout } from "./store-layout";

/** The page frame (ticker, header, cart drawer, footer) every public page sits in. */
export const PageFrame = StoreLayout;

/** The page's one primary action: a button link, to this site or outside it. */
export function PrimaryAction({ action, size = "lg", className }: { action: PageAction; size?: "default" | "lg"; className?: string }) {
  return (
    <Button asChild size={size} className={className}>
      {action.external ? (
        <a href={action.to} rel="noopener">
          {action.label}
        </a>
      ) : (
        <Link to={action.to}>{action.label}</Link>
      )}
    </Button>
  );
}

/** The band at the top of a page: the h1, the intro and the primary action. The only h1 on the page. */
export function PageHero({ h1, intro, action, children }: { h1: string; intro: string; action: PageAction; children?: React.ReactNode }) {
  return (
    <section className="bg-inverse text-inverse-foreground px-4 py-10 sm:px-6 sm:py-14 lg:px-8 xl:px-20">
      <div className="mx-auto max-w-[1312px]">
        <h1 className="max-w-3xl text-3xl leading-tight sm:text-4xl md:text-[2.75rem]">{h1}</h1>
        <p className="text-inverse-muted mt-4 max-w-2xl text-base sm:text-lg">{intro}</p>
        <PrimaryAction action={action} className="mt-6" />
        {children}
      </div>
    </section>
  );
}

/** A width-limited body area under the hero. */
export function PageBody({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <div className={`mx-auto max-w-[1312px] px-4 py-10 sm:px-6 sm:py-14 lg:px-8 xl:px-20 ${className}`}>{children}</div>;
}
