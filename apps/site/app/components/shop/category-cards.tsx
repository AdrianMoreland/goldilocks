import { Link } from "react-router";

import { en } from "../../i18n/en";
import { shop } from "../../i18n/shop";
import { formatEuro } from "../../lib/format";
import type { RangeTile } from "../../lib/insights";

/** Each range is shown by one of its own products, photographed on a transparent background. */
const PHOTO: Record<RangeTile["key"], string> = {
  "gold-coins": "/products/gold-1oz-mapleleaf-coin.webp",
  "gold-bars": "/products/gold-1oz-pamp-bar.webp",
  silver: "/products/silver-1oz-britannia-coin.webp",
  pgm: "/products/platinum-1oz-maple-coin.webp",
};

/** Where each card goes: the category page the range belongs to. */
const TO: Record<RangeTile["key"], string> = {
  "gold-coins": "/buy/gold/coins/",
  "gold-bars": "/buy/gold/bars/",
  silver: "/buy/silver/",
  pgm: "/buy/platinum-palladium/",
};

/** A warm or cool ground per metal, dark in both themes so the cut-out photographs read the same. */
const GROUND: Record<RangeTile["key"], string> = {
  "gold-coins": "from-[#3a2d14] to-[#15110a]",
  "gold-bars": "from-[#33270f] to-[#120e08]",
  silver: "from-[#3b3a38] to-[#161514]",
  pgm: "from-[#2f3236] to-[#121315]",
};

export interface CategoryCardsProps {
  tiles: RangeTile[];
  /** The tile matching the page's category, if any. */
  active?: RangeTile["key"] | null;
}

/** Shop by range (ReUI category-card-6): four large picture cards with the name over the image. Each links to its category page. */
export function CategoryCards({ tiles, active }: CategoryCardsProps) {
  return (
    <section aria-labelledby="ranges-title" className="px-4 pt-12 sm:px-6 lg:px-8 xl:px-20">
      <div className="mx-auto max-w-[1312px]">
        <div className="border-hairline flex items-end justify-between gap-4 border-b border-dashed pb-5">
          <h2 id="ranges-title" className="text-2xl sm:text-3xl">
            {shop.categories.title}
          </h2>
          <Link to="/buy/" className="border-input hover:bg-accent focus-visible:ring-ring/50 inline-flex h-11 items-center gap-1.5 rounded-lg border px-4 text-sm font-medium focus-visible:ring-[3px] focus-visible:outline-hidden">
            {shop.categories.all}
            <span aria-hidden="true">→</span>
          </Link>
        </div>
        <ul className="mt-6 grid grid-cols-2 gap-3 sm:gap-4">
          {tiles.map((tile) => (
            <li key={tile.key}>
              <Link
                to={TO[tile.key]}
                aria-current={active === tile.key ? "page" : undefined}
                className={`group focus-visible:ring-ring/60 relative flex aspect-[4/3] items-end overflow-hidden rounded-2xl bg-gradient-to-br text-[#f7f5f1] focus-visible:ring-[3px] focus-visible:outline-hidden sm:aspect-[16/9] ${GROUND[tile.key]} ${active === tile.key ? "ring-gold ring-2" : ""}`}
              >
                <img src={PHOTO[tile.key]} alt="" width={400} height={400} loading="lazy" decoding="async" className="absolute top-3 right-3 h-[72%] w-auto object-contain motion-safe:transition-transform motion-safe:duration-300 group-hover:scale-105 sm:right-8 sm:h-[85%]" />
                <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-transparent" />
                <div className="relative flex w-full items-end justify-between gap-2 p-3 sm:p-5">
                  <div className="min-w-0">
                    <p className="text-[0.6875rem] opacity-80 sm:text-xs">{tile.from !== null ? shop.categories.from(formatEuro(tile.from)) : shop.categories.products(tile.count)}</p>
                    <h3 className="text-base leading-tight font-semibold sm:text-xl">
                      {en.store.ranges[tile.key]}
                      <span className="sr-only">: {shop.categories.products(tile.count)}</span>
                    </h3>
                  </div>
                  <span className="hidden rounded-full border border-white/50 px-2.5 py-0.5 text-xs tabular-nums sm:inline">{shop.categories.products(tile.count)}</span>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
