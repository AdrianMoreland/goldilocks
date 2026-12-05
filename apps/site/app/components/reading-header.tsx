import type { PageAction } from "../content/types";
import { PrimaryAction } from "./page-parts";

/**
 * The light page header for the FAQ, news and legal pages: a small label, the page's one h1, the intro and the
 * page's primary action. Replaces the dark band; the only h1 on its page.
 */
export function ReadingHeader({ eyebrow, h1, intro, action, children }: { eyebrow?: string; h1: string; intro?: string; action?: PageAction; children?: React.ReactNode }) {
  return (
    <header className="border-hairline border-b px-4 py-10 sm:px-6 sm:py-14 lg:px-8 xl:px-20">
      <div className="mx-auto max-w-[1312px]">
        {eyebrow && <p className="text-gold-text text-xs font-semibold tracking-widest uppercase">{eyebrow}</p>}
        <h1 className="font-heading mt-2 max-w-3xl text-3xl leading-tight sm:text-4xl md:text-5xl">{h1}</h1>
        {intro && <p className="text-muted-foreground mt-4 max-w-2xl text-base leading-7 sm:text-lg">{intro}</p>}
        {action && <PrimaryAction action={action} className="mt-6" />}
        {children}
      </div>
    </header>
  );
}
