import type { HubPageContent, PageContent } from "./types";
import type { Metal } from "../lib/store-types";

// Rewritten from merriongold.ie /gold-price-chart-ireland/ (2026-12-04). Nothing here predicts a price.
export const SPOT_EXPLAINER = {
  heading: "What the spot price is",
  paragraphs: [
    "The spot price is the going wholesale price of a metal in the bullion market, in euro per troy ounce. It is a mid-point of the bids and offers from bullion dealers around the world.",
    "Because it is an average benchmark, it leaves out the spread, settlement terms and order size that apply to a real trade. No bank or broker has to deal at it.",
    "That is why the price you pay or receive is based on the spot price, plus or minus the premium for the product or the buyback, and is confirmed in a quote.",
  ],
} as const;

export const PRICES_HUB: HubPageContent = {
  path: "/prices/",
  seo: {
    title: "Live gold, silver, platinum and palladium prices in euro",
    description: "Live spot prices for gold, silver, platinum and palladium in euro per troy ounce, with a 24-hour chart and a plain explanation of what spot means.",
  },
  h1: "Live precious metal prices in euro",
  intro: "Spot prices for gold, silver, platinum and palladium, in euro per troy ounce. Pick a metal for its chart.",
  primaryAction: { label: "Shop now", to: "/buy/" },
  lastReviewed: "2026-12-04",
  cards: [
    { title: "Gold price", text: "Live gold spot price in euro, with a 24-hour chart.", to: "/prices/gold/" },
    { title: "Silver price", text: "Live silver spot price in euro, with a 24-hour chart.", to: "/prices/silver/" },
    { title: "Platinum price", text: "Live platinum spot price in euro, with a 24-hour chart.", to: "/prices/platinum/" },
    { title: "Palladium price", text: "Live palladium spot price in euro, with a 24-hour chart.", to: "/prices/palladium/" },
  ],
};

export interface MetalPriceContent extends PageContent {
  metal: Metal;
  label: string;
}

const metalPage = (metal: Metal, label: string, shop: string): MetalPriceContent => ({
  metal,
  label,
  path: `/prices/${metal}/`,
  seo: {
    title: `${label} price today in euro`,
    description: `The live ${metal} spot price in euro per troy ounce, with a 24-hour chart and what the spot price means.`,
  },
  h1: `${label} price today`,
  intro: `The live ${metal} spot price in euro per troy ounce, with its movement over the last 24 hours.`,
  primaryAction: { label: `Shop ${metal}`, to: shop },
  lastReviewed: "2026-12-04",
});

export const METAL_PRICES: Record<Metal, MetalPriceContent> = {
  gold: metalPage("gold", "Gold", "/buy/gold/"),
  silver: metalPage("silver", "Silver", "/buy/silver/"),
  // There is one shop page for both platinum and palladium.
  platinum: metalPage("platinum", "Platinum", "/buy/platinum-palladium/"),
  palladium: metalPage("palladium", "Palladium", "/buy/platinum-palladium/"),
};
