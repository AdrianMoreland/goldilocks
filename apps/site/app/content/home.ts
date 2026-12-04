import { FACTS } from "../config/facts";
import type { HubCard, PageContent } from "./types";

export interface HomeContent extends PageContent {
  pricesHeading: string;
  routes: readonly HubCard[];
  metalRoutes: readonly HubCard[];
  trustHeading: string;
  /** Each line is a fact published on merriongold.ie (see FACTS for the shared ones). */
  trust: readonly { title: string; text: string }[];
  reviews: { text: string; links: readonly { label: string; href: string }[] };
  contactHeading: string;
}

// Rewritten from the merriongold.ie home page (2026-12-04). Nothing here that the live site does not say.
export const HOME: HomeContent = {
  path: "/",
  seo: {
    title: "Buy and sell gold and silver in Dublin, Cork and online",
    description: "Buy and sell gold, silver, platinum and palladium bars and coins at prices based on the live spot rate. Dublin, Blanchardstown and Cork.",
  },
  h1: "Buy and sell gold and silver in Ireland",
  intro: "Gold, silver, platinum and palladium bars and coins at prices based on the live spot rate. Irish-owned, trading since 2013.",
  primaryAction: { label: "Shop now", to: "/buy/" },
  lastReviewed: "2026-12-04",
  pricesHeading: "Live prices",
  routes: [
    { title: "Sell gold or silver", text: "Bring your items to us for testing and verification. We agree a live price on the spot and pay you by bank transfer.", to: "/sell-gold/" },
    { title: "Safe deposit boxes", text: "Store what you buy in your own safe deposit box at the Dublin vault, from less than €5 per week.", to: "/safe-deposit-box/" },
    { title: "How to buy", text: "Pick your products, send an order request, and collect from a branch. Collection only.", to: "/how-to-buy/" },
  ],
  metalRoutes: [
    { title: "Gold", text: "Bars from 1 g to 1 kg, and coins.", to: "/buy/gold/" },
    { title: "Silver", text: "Bars and coins.", to: "/buy/silver/" },
    { title: "Platinum and palladium", text: "Bars and coins.", to: "/buy/platinum-palladium/" },
    { title: "Copper", text: "Copper bars.", to: "/buy/copper/" },
  ],
  trustHeading: "Why people buy from Merrion Gold",
  trust: [
    { title: "Irish-owned and operated", text: "Founded in 2013, with branches in Dublin (Burlington Road and Blanchardstown) and Cork." },
    { title: "Stock on hand", text: "Gold bars from 1 g to 1 kg, plus silver, platinum and palladium bars and coins such as Krugerrands, Canadian Maples, Britannias and American Eagles, ready to collect when in stock." },
    { title: "We buy back what we sell", text: FACTS.guaranteedBuyback.value },
    { title: "Gold is VAT-free", text: FACTS.vatFree.gold.value },
    { title: "Pay your way", text: `${FACTS.paymentWhenBuying.value.join(", ")}.` },
  ],
  reviews: {
    text: "Rated by 428 customers on Trustpilot (December 2026).",
    links: [
      { label: "Read the reviews", href: "https://www.trustpilot.com/review/merriongold.ie" },
    ],
  },
  contactHeading: "Talk to the trading team",
};
