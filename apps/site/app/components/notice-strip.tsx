import { useState } from "react";
import { Link } from "react-router";

export interface Notice {
  /** The notice itself, one short sentence. No codes or offers: this strip only informs. */
  text: string;
  /** An optional link after the text. */
  link?: { label: string; to: string };
}

/**
 * A dark one-line strip for site notices (coupon-6 pattern, without any code): prices delayed, VAT-free silver.
 * Notices sit in one row; on a phone the row scrolls sideways instead of wrapping. The close button hides the
 * strip for this page view. Props-driven: the layout decides what to say.
 */
export function NoticeStrip({ notices }: { notices: readonly Notice[] }) {
  const [open, setOpen] = useState(true);
  if (!open || notices.length === 0) return null;
  return (
    <div role="region" aria-label="Notices" className="bg-inverse text-inverse-foreground border-inverse-foreground/10 flex w-full min-w-0 items-center border-b text-xs print:hidden">
      <ul className="flex min-w-0 flex-1 items-center gap-x-6 overflow-x-auto px-4 py-2 whitespace-nowrap [scrollbar-width:none] sm:justify-center sm:px-6">
        {notices.map((n) => (
          <li key={n.text} className="flex shrink-0 items-center gap-2">
            <span aria-hidden="true" className="bg-gold size-1.5 rounded-full" />
            <span>{n.text}</span>
            {n.link && (
              <Link to={n.link.to} className="text-inverse-foreground inline-flex min-h-11 items-center font-semibold underline underline-offset-4 hover:no-underline">
                {n.link.label}
              </Link>
            )}
          </li>
        ))}
      </ul>
      <button type="button" aria-label="Close notices" onClick={() => setOpen(false)} className="hover:bg-inverse-foreground/10 focus-visible:ring-ring/60 flex size-11 shrink-0 items-center justify-center focus-visible:ring-[3px] focus-visible:outline-hidden focus-visible:ring-inset">
        <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
          <path d="M18 6 6 18M6 6l12 12" />
        </svg>
      </button>
    </div>
  );
}
