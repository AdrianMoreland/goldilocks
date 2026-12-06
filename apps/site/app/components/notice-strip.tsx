import { useState } from "react";
import { Link } from "react-router";

import { Bolt, Close } from "./icons";

export interface Notice {
  /** The notice itself, one short sentence. No codes or offers: this strip only informs. */
  text: string;
  /** An optional small button after the text. */
  link?: { label: string; to: string };
}

/**
 * A dark one-line notice strip (reui coupon-6) without any code: a bolt icon, the notice, a small light button for
 * its link, and a close button on the right. Several notices sit in one row; on a phone the row scrolls sideways
 * instead of wrapping. Closing hides the strip for this page view. Props only: the layout decides what to say.
 */
export function NoticeStrip({ notices }: { notices: readonly Notice[] }) {
  const [open, setOpen] = useState(true);
  if (!open || notices.length === 0) return null;
  return (
    <div role="region" aria-label="Notices" className="bg-inverse text-inverse-foreground flex w-full min-w-0 items-center text-[0.8125rem] print:hidden">
      <Bolt size={16} className="mx-3 shrink-0 opacity-80 sm:ms-8 sm:me-3" />
      <ul className="flex min-w-0 flex-1 items-center gap-x-8 self-stretch overflow-x-auto py-1.5 whitespace-nowrap [scrollbar-width:none]">
        {notices.map((n) => (
          <li key={n.text} className="flex shrink-0 items-center gap-3">
            <span>{n.text}</span>
            {n.link && (
              <Link to={n.link.to} className="bg-inverse-foreground text-inverse focus-visible:ring-ring tap inline-flex h-7 items-center rounded-md px-2.5 text-xs font-medium hover:opacity-90 focus-visible:ring-2 focus-visible:outline-hidden">
                {n.link.label}
              </Link>
            )}
          </li>
        ))}
      </ul>
      <button type="button" aria-label="Close notices" onClick={() => setOpen(false)} className="hover:bg-inverse-foreground/10 focus-visible:ring-ring/60 flex size-11 shrink-0 items-center justify-center focus-visible:ring-[3px] focus-visible:outline-hidden focus-visible:ring-inset sm:me-4">
        <Close size={14} />
      </button>
    </div>
  );
}
