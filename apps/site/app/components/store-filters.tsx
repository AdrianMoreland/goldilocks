import { useEffect, useState } from "react";
import { Button } from "@goldilocks/ui/button";
import { Checkbox } from "@goldilocks/ui/checkbox";
import { Label } from "@goldilocks/ui/label";
import { RangeSlider } from "@goldilocks/ui/range-slider";
import { Separator } from "@goldilocks/ui/separator";
import { Sheet, SheetContent, SheetClose, SheetDescription, SheetFooter, SheetHeader, SheetTitle, SheetTrigger } from "@goldilocks/ui/sheet";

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
}

const toggle = <T,>(list: T[], item: T, on: boolean) => (on ? [...list, item] : list.filter((x) => x !== item));

function CheckGroup<T extends string>({ legend, items, selected, label, onToggle, idPrefix }: { legend: string; items: readonly T[]; selected: T[]; label: (item: T) => string; onToggle: (item: T, on: boolean) => void; idPrefix: string }) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 text-sm font-semibold">{legend}</legend>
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
function RangeFilter({ title, bounds, value, onCommit, format, thumbLabels, step }: { title: string; bounds: Range; value: Range | null; onCommit: (value: Range | null) => void; format: (n: number) => string; thumbLabels: [string, string]; step: number }) {
  const current = value ?? bounds;
  const [draft, setDraft] = useState<Range>(current);
  useEffect(() => setDraft([value?.[0] ?? bounds[0], value?.[1] ?? bounds[1]]), [value, bounds]);

  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm font-semibold">{title}</p>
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

/** The store's filter panel: metal, type, weight, price, mint and availability. */
export function StoreFilters({ value, onChange, bounds, mints, idPrefix = "f" }: StoreFiltersProps) {
  const count = activeFilterCount(value);
  return (
    <div className="bg-card flex w-full flex-col gap-4 rounded-lg border p-4">
      <p className="text-muted-foreground text-xs font-semibold tracking-widest uppercase">{en.filters.title}</p>
      <CheckGroup legend={en.filters.metal} items={METALS} selected={value.metals} label={(m) => en.filters.metals[m]} idPrefix={`${idPrefix}-metal`} onToggle={(m, on) => onChange({ ...value, metals: toggle(value.metals, m, on) })} />
      <Separator />
      <CheckGroup legend={en.filters.type} items={PRODUCT_TYPES} selected={value.types} label={(t) => en.filters.types[t]} idPrefix={`${idPrefix}-type`} onToggle={(t, on) => onChange({ ...value, types: toggle(value.types, t, on) })} />
      <Separator />
      <RangeFilter title={en.filters.price} bounds={bounds.price} value={value.price} format={formatEuro} step={10} thumbLabels={[en.filters.minPrice, en.filters.maxPrice]} onCommit={(price) => onChange({ ...value, price })} />
      <Separator />
      <RangeFilter title={en.filters.weight} bounds={bounds.weight} value={value.weight} format={formatWeight} step={1} thumbLabels={[en.filters.minWeight, en.filters.maxWeight]} onCommit={(weight) => onChange({ ...value, weight })} />
      <Separator />
      <CheckGroup legend={en.filters.mint} items={mints} selected={value.mints} label={(m) => m} idPrefix={`${idPrefix}-mint`} onToggle={(m, on) => onChange({ ...value, mints: toggle(value.mints, m, on) })} />
      <Separator />
      <CheckGroup legend={en.filters.availability} items={AVAILABILITIES} selected={value.availability} label={(a) => en.product.availability[a]} idPrefix={`${idPrefix}-avail`} onToggle={(a, on) => onChange({ ...value, availability: toggle(value.availability, a, on) })} />
      <Button type="button" variant="ghost" size="sm" className="-ml-2 w-fit" disabled={count === 0} onClick={() => onChange(emptyFilters())}>
        {en.filters.clearAll}
      </Button>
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
      <SheetContent side="bottom" className="max-h-[85vh] overflow-y-auto">
        <SheetHeader>
          <SheetTitle>{en.filters.title}</SheetTitle>
          <SheetDescription>{en.filters.sheetDescription}</SheetDescription>
        </SheetHeader>
        <div className="px-4">
          <StoreFilters {...props} idPrefix="sheet" />
        </div>
        <SheetFooter>
          <SheetClose asChild>
            <Button type="button">{en.filters.done}</Button>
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
    ...value.metals.map((m) => ({ key: `metal-${m}`, label: en.filters.metals[m], remove: () => onChange({ ...value, metals: value.metals.filter((x) => x !== m) }) })),
    ...value.types.map((t) => ({ key: `type-${t}`, label: en.filters.types[t], remove: () => onChange({ ...value, types: value.types.filter((x) => x !== t) }) })),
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
          <button type="button" onClick={chip.remove} aria-label={en.filters.remove(chip.label)} className="bg-secondary hover:bg-accent focus-visible:ring-ring/50 inline-flex items-center gap-1.5 rounded-sm border px-2.5 py-1 text-sm focus-visible:ring-4 focus-visible:outline-hidden">
            {chip.label}
            <span aria-hidden="true">×</span>
          </button>
        </li>
      ))}
      <li>
        <Button type="button" variant="ghost" size="sm" onClick={() => onChange(emptyFilters())}>
          {en.filters.clearAll}
        </Button>
      </li>
    </ul>
  );
}
