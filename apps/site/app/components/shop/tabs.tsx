import { useId, useRef, useState } from "react";

export interface TabItem {
  id: string;
  label: string;
  content: React.ReactNode;
}

/** An accessible tab strip (arrow keys, Home and End move between tabs). Every panel stays in the page, so the prerendered HTML holds all of them. */
export function Tabs({ items, label, className = "" }: { items: TabItem[]; label: string; className?: string }) {
  const uid = useId();
  const [active, setActive] = useState(items[0]!.id);
  const refs = useRef<Record<string, HTMLButtonElement | null>>({});
  const move = (event: React.KeyboardEvent, index: number) => {
    const last = items.length - 1;
    const next = event.key === "ArrowRight" ? (index + 1) % items.length : event.key === "ArrowLeft" ? (index - 1 + items.length) % items.length : event.key === "Home" ? 0 : event.key === "End" ? last : -1;
    if (next < 0) return;
    event.preventDefault();
    const target = items[next]!;
    setActive(target.id);
    refs.current[target.id]?.focus();
  };
  return (
    <div className={className}>
      <div role="tablist" aria-label={label} className="border-hairline -mx-4 flex overflow-x-auto border-b px-4 sm:mx-0 sm:px-0">
        {items.map((item, i) => {
          const on = item.id === active;
          return (
            <button
              key={item.id}
              ref={(el) => {
                refs.current[item.id] = el;
              }}
              id={`${uid}-tab-${item.id}`}
              role="tab"
              type="button"
              aria-selected={on}
              aria-controls={`${uid}-panel-${item.id}`}
              tabIndex={on ? 0 : -1}
              onClick={() => setActive(item.id)}
              onKeyDown={(e) => move(e, i)}
              className={`focus-visible:ring-ring/50 -mb-px min-h-11 shrink-0 border-b-2 px-4 text-sm font-medium whitespace-nowrap focus-visible:ring-[3px] focus-visible:outline-hidden focus-visible:ring-inset sm:flex-1 sm:px-6 ${on ? "border-foreground text-foreground" : "text-muted-foreground hover:text-foreground border-transparent"}`}
            >
              {item.label}
            </button>
          );
        })}
      </div>
      {items.map((item) => (
        <div key={item.id} id={`${uid}-panel-${item.id}`} role="tabpanel" aria-labelledby={`${uid}-tab-${item.id}`} hidden={item.id !== active} tabIndex={0} className="focus-visible:ring-ring/50 pt-8 focus-visible:ring-[3px] focus-visible:outline-hidden">
          {item.content}
        </div>
      ))}
    </div>
  );
}
