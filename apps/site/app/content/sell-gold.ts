import { FACTS } from "../config/facts";
import type { ContentPageContent } from "./types";

// Rewritten from merriongold.ie /sell-gold/ and FAQ 10 to 12 (2026-12-04). Where the old pages disagree on how fast we
// pay, the owner's decision (FACTS.sellerPayment) is used.
export const SELL_GOLD: ContentPageContent = {
  path: "/sell-gold/",
  seo: {
    title: "Sell gold and silver in Dublin and Cork",
    description: "Sell gold, silver, platinum and palladium bars and coins to Merrion Gold. We test and weigh in branch, price from the live spot rate and pay by bank transfer.",
  },
  h1: "Sell gold and silver to Merrion Gold",
  intro: "Bring your bars and coins to a branch. We test and weigh them while you wait, agree a price based on the live spot rate, and pay you by bank transfer.",
  primaryAction: { label: `Call ${FACTS.phone.value.display}`, to: `tel:${FACTS.phone.value.tel}`, external: true },
  lastReviewed: "2026-12-04",
  sections: [
    {
      id: "what-we-buy",
      heading: "What we buy",
      items: [
        "Gold, silver, platinum and palladium.",
        "Bars and coins.",
        "Items you bought from us, and items you bought somewhere else.",
      ],
    },
    {
      id: "what-to-bring",
      heading: "What to bring",
      paragraphs: ["Your items and photo ID. Selling takes place in branch: we cannot test or price items without seeing them."],
    },
    {
      id: "how-priced",
      heading: "How we price it",
      paragraphs: [
        "We start from the live spot price of the metal. We then test and weigh each item at the branch, and make you an offer on the spot.",
        "The price depends on the spot price at that moment, so it can differ from an estimate made earlier in the day.",
      ],
    },
    {
      id: "how-paid",
      heading: "How and when you are paid",
      paragraphs: [FACTS.sellerPayment.value],
    },
    {
      id: "buyback-guarantee",
      heading: "Our buyback guarantee",
      paragraphs: [FACTS.guaranteedBuyback.value],
    },
  ],
};

export const SELL_CONTACT = "Not sure what you have? Call or message us first and we will tell you what to bring.";
