import { useEffect, useState } from "react";
import { Button } from "@goldilocks/ui/button";
import { Checkbox } from "@goldilocks/ui/checkbox";
import { Label } from "@goldilocks/ui/label";
import { RangeSlider } from "@goldilocks/ui/range-slider";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@goldilocks/ui/select";
import { Sheet, SheetContent, SheetClose, SheetDescription, SheetFooter, SheetHeader, SheetTitle, SheetTrigger } from "@goldilocks/ui/sheet";

import { BRANCHES, getBranch, isBranchCode } from "../config/company";
import { en } from "../i18n/en";
import { activeFilterCount, emptyFilters, type Bounds, type Range, type StoreFilterState } from "../lib/filters";
import { formatEuro, formatWeight } from "../lib/format";
import { AVAILABILITIES, METALS, PRODUCT_TYPES } from "../lib/store-types";

export interface StoreFiltersProps {
  value: StoreFilterState;
  onChange: (value: StoreFilterState) => void;
  bounds: Bounds;
  mints: string[];
  /** Keeps ids unique when the filters are rendered twice (sidebar and sheet). */
  idPrefix?: string;
  /** Without the card frame, inside the phone sheet. */
  bare?: boolean;
}

const toggle = <T,>(list: T[], item: T, on: boolean) => (on ? [...list, item] : list.filter((x) => x !== item));

function CheckGroup<T extends string>({ legend, items, selected, label, onToggle, idPrefix, hideLegend }: { legend: string; items: readonly T[]; selected: T[]; label: (item: T) => string; onToggle: (item: T, on: boolean) => void; idPrefix: string; hideLegend?: boolean }) {
  return (
    <fieldset className="flex flex-col gap-2.5">
      <legend className={hideLegend ? "sr-only" : "mb-2.5 text-sm font-semibold"}>{legend}</legend>
      {items.map((item) => (
        <div key={item} className="flex items-center gap-2">
          <Checkbox id={`${idPrefix}-${item}`} checked={selected.includes(item)} onCheckedChange={(on) => onToggle(item, on === true)} />
          <Label htmlFor={`${idPrefix}-${item}`} className="font-normal">
            {label(item)}
          </Label>
        </div>
      ))}
    </fieldset>
  );
}

/** A two-thumb slider that moves freely while dragging and writes to the filters (and so the URL) only on release. */
function RangeFilter({ title, bounds, value, onCommit, format, thumbLabels, step, hideTitle }: { title: string; bounds: Range; value: Range | null; onCommit: (value: Range | null) => void; format: (n: number) => string; thumbLabels: [string, string]; step: number; hideTitle?: boolean }) {
  const current = value ?? bounds;
  const [draft, setDraft] = useState<Range>(current);
  useEffect(() => setDraft([value?.[0] ?? bounds[0], value?.[1] ?? bounds[1]]), [value, bounds]);

  return (
    <div className="flex flex-col gap-2">
      <p className={hideTitle ? "sr-only" : "mb-1 text-sm font-semibold"}>{title}</p>
      <RangeSlider
        min={bounds[0]}
        max={bounds[1]}
        step={step}
        value={draft}
        onValueChange={setDraft}
        onValueCommit={(next) => onCommit(next[0] === bounds[0] && next[1] === bounds[1] ? null : [next[0] as number, next[1] as number])}
        thumbLabels={thumbLabels}
      />
      <div className="text-muted-foreground flex justify-between text-sm tabular-nums">
        <span>{format(draft[0])}</span>
        <span>{format(draft[1])}</span>
      </div>
    </div>
  );
}

/** A filter section that starts folded; it opens by itself when one of its filters is in use. */
function Collapsible({ title, active, children }: { title: string; active: boolean; children: React.ReactNode }) {
  return (
    <details className="group border-t pt-3" open={active || undefined}>
      <summary className="focus-visible:ring-ring/50 -mx-1 flex cursor-pointer list-none items-center justify-between rounded-sm px-1 py-1 text-sm font-semibold focus-visible:ring-[3px] focus-visible:outline-hidden">
        {title}
        <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-muted-foreground transition-transform group-open:rotate-180">
          <path d="m6 9 6 6 6-6" />
        </svg>
      </summary>
      <div className="pt-3 pb-1">{children}</div>
    </details>
  );
}

const ANY = "any";

/** The store's filter panel. Metal, type, price and Collect from are open; weight, mint and availability fold. */
export function StoreFilters({ value, onChange, bounds, mints, idPrefix = "f", bare }: StoreFiltersProps) {
  const count = activeFilterCount(value);
  return (
    <div className={`flex w-full flex-col gap-4 ${bare ? "" : "bg-card rounded-lg border p-4"}`}>
      <div className={`flex items-center justify-between ${bare ? "hidden" : ""}`}>
        <p className="text-muted-foreground text-xs font-semibold tracking-widest uppercase">{en.filters.title}</p>
        {count > 0 && (
          <button type="button" className="text-gold-text focus-visible:ring-ring/50 rounded-sm text-xs font-medium underline underline-offset-4 focus-visible:ring-[3px] focus-visible:outline-hidden" onClick={() => onChange(emptyFilters())}>
            {en.filters.clearAll}
          </button>
        )}
      </div>
      <CheckGroup legend={en.filters.metal} items={METALS} selected={value.metals} label={(m) => en.filters.metals[m]} idPrefix={`${idPrefix}-metal`} onToggle={(m, on) => onChange({ ...value, metals: toggle(value.metals, m, on) })} />
      <div className="border-t pt-4">
        <CheckGroup legend={en.filters.type} items={PRODUCT_TYPES} selected={value.types} label={(t) => en.filters.types[t]} idPrefix={`${idPrefix}-type`} onToggle={(t, on) => onChange({ ...value, types: toggle(value.types, t, on) })} />
      </div>
      <div className="border-t pt-4">
        <RangeFilter title={en.filters.price} bounds={bounds.price} value={value.price} format={formatEuro} step={10} thumbLabels={[en.filters.minPrice, en.filters.maxPrice]} onCommit={(price) => onChange({ ...value, price })} />
      </div>
      <div className="flex flex-col gap-2 border-t pt-4">
        <Label htmlFor={`${idPrefix}-collect`} className="text-sm font-semibold">
          {en.filters.collectFrom}
        </Label>
        <Select value={value.branch ?? ANY} onValueChange={(v) => onChange({ ...value, branch: isBranchCode(v) ? v : null })}>
          <SelectTrigger id={`${idPrefix}-collect`} className="bg-background dark:bg-background w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ANY}>{en.filters.anyBranch}</SelectItem>
            {BRANCHES.map((b) => (
              <SelectItem key={b.code} value={b.code}>
                {b.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="-mt-1 flex flex-col gap-1">
        <Collapsible title={en.filters.weight} active={value.weight !== null}>
          <RangeFilter hideTitle title={en.filters.weight} bounds={bounds.weight} value={value.weight} format={formatWeight} step={1} thumbLabels={[en.filters.minWeight, en.filters.maxWeight]} onCommit={(weight) => onChange({ ...value, weight })} />
        </Collapsible>
        <Collapsible title={en.filters.mint} active={value.mints.length > 0}>
          <CheckGroup hideLegend legend={en.filters.mint} items={mints} selected={value.mints} label={(m) => m} idPrefix={`${idPrefix}-mint`} onToggle={(m, on) => onChange({ ...value, mints: toggle(value.mints, m, on) })} />
        </Collapsible>
        <Collapsible title={en.filters.availability} active={value.availability.length > 0}>
          <CheckGroup hideLegend legend={en.filters.availability} items={AVAILABILITIES} selected={value.availability} label={(a) => en.product.availability[a]} idPrefix={`${idPrefix}-avail`} onToggle={(a, on) => onChange({ ...value, availability: toggle(value.availability, a, on) })} />
        </Collapsible>
      </div>
    </div>
  );
}

/** On a phone the same filters open from a button in a bottom sheet. */
export function StoreFiltersSheet(props: Omit<StoreFiltersProps, "idPrefix">) {
  const count = activeFilterCount(props.value);
  return (
    <Sheet>
      <SheetTrigger asChild>
        <Button type="button" variant="outline">
          {en.filters.button(count)}
        </Button>
      </SheetTrigger>
      <SheetContent side="bottom" className="max-h-[88vh] overflow-y-auto rounded-t-xl">
        <SheetHeader>
          <SheetTitle className="text-xl">{en.filters.title}</SheetTitle>
          <SheetDescription>{en.filters.sheetDescription}</SheetDescription>
        </SheetHeader>
        <div className="px-4">
          <StoreFilters {...props} idPrefix="sheet" bare />
        </div>
        <SheetFooter className="bg-background sticky bottom-0 flex-row border-t">
          <Button type="button" variant="outline" className="flex-1" disabled={count === 0} onClick={() => props.onChange(emptyFilters())}>
            {en.filters.clearAll}
          </Button>
          <SheetClose asChild>
            <Button type="button" className="flex-1">
              {en.filters.done}
            </Button>
          </SheetClose>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}

export interface ActiveFilterChipsProps {
  value: StoreFilterState;
  onChange: (value: StoreFilterState) => void;
}

/** One removable chip per active filter, so the customer always sees what is narrowing the list. */
export function ActiveFilterChips({ value, onChange }: ActiveFilterChipsProps) {
  const chips: { key: string; label: string; remove: () => void }[] = [
    ...(value.search.trim() ? [{ key: "search", label: en.filters.search(value.search.trim()), remove: () => onChange({ ...value, search: "" }) }] : []),
    ...value.metals.map((m) => ({ key: `metal-${m}`, label: en.filters.metals[m], remove: () => onChange({ ...value, metals: value.metals.filter((x) => x !== m) }) })),
    ...value.types.map((t) => ({ key: `type-${t}`, label: en.filters.types[t], remove: () => onChange({ ...value, types: value.types.filter((x) => x !== t) }) })),
    ...(value.branch ? [{ key: "branch", label: en.filters.inStockAt(getBranch(value.branch)?.shortName ?? value.branch), remove: () => onChange({ ...value, branch: null }) }] : []),
    ...value.mints.map((m) => ({ key: `mint-${m}`, label: m, remove: () => onChange({ ...value, mints: value.mints.filter((x) => x !== m) }) })),
    ...value.availability.map((a) => ({ key: `avail-${a}`, label: en.product.availability[a], remove: () => onChange({ ...value, availability: value.availability.filter((x) => x !== a) }) })),
    ...(value.weight ? [{ key: "weight", label: en.filters.range(formatWeight(value.weight[0]), formatWeight(value.weight[1])), remove: () => onChange({ ...value, weight: null }) }] : []),
    ...(value.price ? [{ key: "price", label: en.filters.range(formatEuro(value.price[0]), formatEuro(value.price[1])), remove: () => onChange({ ...value, price: null }) }] : []),
  ];
  if (chips.length === 0) return null;
  return (
    <ul aria-label={en.filters.active} className="flex flex-wrap items-center gap-2">
      {chips.map((chip) => (
        <li key={chip.key}>
          <button type="button" onClick={chip.remove} aria-label={en.filters.remove(chip.label)} className="bg-card hover:border-gold focus-visible:ring-ring/50 inline-flex h-8 items-center gap-2 rounded-full border px-3 text-sm focus-visible:ring-4 focus-visible:outline-hidden">
            {chip.label}
            <span aria-hidden="true" className="text-muted-foreground">×</span>
          </button>
        </li>
      ))}
      <li>
        <button type="button" className="text-gold-text focus-visible:ring-ring/50 rounded-sm px-1 text-sm font-medium underline underline-offset-4 focus-visible:ring-[3px] focus-visible:outline-hidden" onClick={() => onChange(emptyFilters())}>
          {en.filters.clearAll}
        </button>
      </li>
    </ul>
  );
}
