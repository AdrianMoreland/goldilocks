import { createContext, useContext } from "react";

import { buildMeta, normalisePath } from "./seo";
import type { Metal, ProductType } from "./store-types";
import { emptyFilters, type StoreFilterState } from "./filters";

/** A store page opened on a category, such as /buy/gold/bars/. The page is the store with these filters applied. */
export interface BuyPreset {
  path: string;
  /** The route's id; two routes cannot share the buy.tsx file under one id. */
  id: string;
  title: string;
  description: string;
  metals: readonly Metal[];
  types: readonly ProductType[];
  /** Copper is not a metal of the catalogue yet, so its presets filter by the word. */
  search?: string;
}

const preset = (slug: string, title: string, description: string, f: Partial<Pick<BuyPreset, "metals" | "types" | "search">>): BuyPreset => ({
  path: `/buy/${slug}/`,
  id: `buy-${slug.replace(/\//g, "-")}`,
  title,
  description,
  metals: f.metals ?? [],
  types: f.types ?? [],
  search: f.search,
});

export const BUY_PRESETS: readonly BuyPreset[] = [
  preset("gold", "Buy gold bars and coins", "Gold bars and coins at prices based on the live spot rate, with stock at our Dublin and Cork branches.", { metals: ["gold"] }),
  preset("gold/bars", "Buy gold bars", "Gold bars from 1 g to 1 kg at prices based on the live spot rate.", { metals: ["gold"], types: ["bar"] }),
  preset("gold/coins", "Buy gold coins", "Gold coins at prices based on the live spot rate, including Krugerrands, Maple Leafs, Britannias and Eagles.", { metals: ["gold"], types: ["coin"] }),
  preset("silver", "Buy silver bars and coins", "Silver bars and coins at prices based on the live spot rate.", { metals: ["silver"] }),
  preset("silver/bars", "Buy silver bars", "Silver bars at prices based on the live spot rate.", { metals: ["silver"], types: ["bar"] }),
  preset("silver/coins", "Buy silver coins", "Silver coins at prices based on the live spot rate.", { metals: ["silver"], types: ["coin"] }),
  preset("platinum-palladium", "Buy platinum and palladium", "Platinum and palladium bars and coins at prices based on the live spot rate.", { metals: ["platinum", "palladium"] }),
  preset("platinum-palladium/bars", "Buy platinum and palladium bars", "Platinum and palladium bars at prices based on the live spot rate.", { metals: ["platinum", "palladium"], types: ["bar"] }),
  preset("platinum-palladium/coins", "Buy platinum and palladium coins", "Platinum and palladium coins at prices based on the live spot rate.", { metals: ["platinum", "palladium"], types: ["coin"] }),
  preset("copper", "Buy copper", "Copper bars at prices based on the live spot rate.", { search: "copper" }),
  preset("copper/bars", "Buy copper bars", "Copper bars at prices based on the live spot rate.", { search: "copper", types: ["bar"] }),
];

export const presetForPath = (pathname: string): BuyPreset | undefined => BUY_PRESETS.find((p) => p.path === normalisePath(pathname));

/** The route file path segment for the route config: "/buy/gold/bars/" becomes "buy/gold/bars". */
export const presetRoutePath = (p: BuyPreset) => p.path.replace(/^\/|\/$/g, "");

export const presetFilters = (p: BuyPreset): StoreFilterState => ({ ...emptyFilters(), metals: [...p.metals], types: [...p.types], search: p.search ?? "" });

export const presetMeta = (p: BuyPreset) => buildMeta({ title: p.title, description: p.description, path: p.path });

/** The preset of the store page being shown; null on /buy/. Read by routes/buy.tsx for its first filters. */
export const BuyPresetContext = createContext<BuyPreset | null>(null);
export const useBuyPreset = () => useContext(BuyPresetContext);
