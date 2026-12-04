import { CASH_HANDLING_FEE_PERCENT } from "../config/order-notices";
import { FACTS } from "../config/facts";
import type { ContentPageContent } from "./types";

// Rewritten from merriongold.ie /how-to-buy/ and FAQ 3 and 7 to 9 (2026-12-04). The old pages describe ordering by
// phone, cheque, delivery and 1 to 2 or 7 to 10 day waits; the owner's decisions replace those.
export const HOW_TO_BUY: ContentPageContent = {
  path: "/how-to-buy/",
  seo: {
    title: "How to buy gold and silver from Merrion Gold",
    description: "How ordering works: add to cart, send an order request, pay after our confirmed quote, and collect in branch with photo ID. Collection only.",
  },
  h1: "How to buy from Merrion Gold",
  intro: "Choose your products, send an order request, and collect from a branch. We confirm your price before you pay.",
  primaryAction: { label: "Shop now", to: "/buy/" },
  lastReviewed: "2026-12-04",
  sections: [
    {
      id: "steps",
      heading: "The order in six steps",
      items: [
        "Add products to your cart.",
        "Send us your order request.",
        "We send you a confirmed quote.",
        "You pay by bank transfer, card or cash.",
        "The price is locked when your funds land with us.",
        "Collect in branch with photo ID.",
      ],
    },
    {
      id: "price",
      heading: "When your price is fixed",
      paragraphs: [
        FACTS.priceNotice.value,
        "The prices on the site are guides. We send a confirmed quote for your order, and your price is locked at the moment your funds are received.",
      ],
    },
    {
      id: "payment",
      heading: "How to pay",
      items: [
        "Bank transfer. You can pay when the price suits you, then collect when your order is ready.",
        "Card, in person at the branch.",
        `Cash, in person at the branch. Cash payments carry a ${CASH_HANDLING_FEE_PERCENT}% handling fee.`,
      ],
    },
    {
      id: "collection",
      heading: "Collection only",
      paragraphs: [FACTS.delivery.value, `Bring photo ID when you collect. You can collect from any of our branches: ${FACTS.branches.value.map((b) => b.name).join(", ")}.`],
    },
    {
      id: "wait",
      heading: "How long it takes",
      paragraphs: [FACTS.orderWait.value, "Each product shows whether it is in stock."],
    },
  ],
};
