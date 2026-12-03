import { en } from "../i18n/en";
import { formatEuro } from "../lib/format";
import type { RangeTile } from "../lib/insights";

/** Each range is shown by one of its own products, photographed on a transparent background. */
const PHOTO: Record<RangeTile["key"], string> = {
  "gold-coins": "/products/gold-1oz-mapleleaf-coin.webp",
  "gold-bars": "/products/gold-1oz-pamp-bar.webp",
  silver: "/products/silver-1oz-britannia-coin.webp",
  pgm: "/products/platinum-1oz-maple-coin.webp",
};

export interface RangeTilesProps {
  tiles: RangeTile[];
  /** The tile matching the current Metal and Type filters, if any. */
  active?: RangeTile["key"] | null;
  onPick: (tile: RangeTile) => void;
}

/** Shop by range: four tiles in the hero with live product counts and from-prices; each sets Metal and Type. */
export function RangeTiles({ tiles, active, onPick }: RangeTilesProps) {
  return (
    <nav aria-label={en.store.ranges.label} className="mt-6">
      <ul className="grid grid-cols-2 gap-2 sm:gap-2.5 lg:grid-cols-4">
        {tiles.map((tile) => (
          <li key={tile.key}>
            <button
              type="button"
              aria-pressed={active === tile.key}
              onClick={() => onPick(tile)}
              className={`bg-background text-foreground focus-visible:ring-ring/60 flex h-full w-full items-center gap-2.5 rounded-lg border px-3 py-2.5 text-left sm:gap-3 sm:px-3.5 sm:py-3 transition-colors focus-visible:ring-[3px] focus-visible:outline-hidden ${active === tile.key ? "border-gold ring-gold ring-1" : "border-transparent hover:border-gold/60"}`}
            >
              <span aria-hidden="true" className="flex size-8 shrink-0 items-center justify-center sm:size-11">
                <img src={PHOTO[tile.key]} alt="" width={44} height={44} loading="eager" decoding="async" className="size-8 object-contain sm:size-11" />
              </span>
              <span className="flex min-w-0 flex-col">
                <span className="text-sm leading-tight font-semibold sm:text-base">{en.store.ranges[tile.key]}</span>
                <span className="text-muted-foreground text-xs tabular-nums sm:text-[0.8125rem]">{en.store.ranges.meta(tile.count, tile.from !== null ? formatEuro(tile.from) : null)}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </nav>
  );
}
