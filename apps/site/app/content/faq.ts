import { FACTS } from "../config/facts";
import { CASH_HANDLING_FEE_PERCENT } from "../config/order-notices";
import type { PageAction, PageContent } from "./types";

export interface FaqItem {
  id: string;
  question: string;
  answer: readonly string[];
  link?: PageAction;
}

export interface FaqGroup {
  /** The anchor for the topic, such as /faq/#buying. */
  id: string;
  heading: string;
  items: readonly FaqItem[];
}

export interface FaqContent extends PageContent {
  groups: readonly FaqGroup[];
}

const vaults = FACTS.hours.vaults.value;

// The 14 questions on merriongold.ie /faq/, regrouped by topic and answered from the owner decisions (2026-12-04).
// Where the live answer differs (payment by cheque, delivery, no live prices, 1 to 2 weeks, next-day payment), the decision is used.
export const FAQ: FaqContent = {
  path: "/faq/",
  seo: {
    title: "Frequently asked questions",
    description: "Answers on buying, selling, storing and pricing gold and silver with Merrion Gold: payment, collection, waiting times, buyback and live prices.",
  },
  h1: "Frequently asked questions",
  intro: `Answers to the questions we hear most. For anything else, call ${FACTS.phone.value.display} or email ${FACTS.email.value}.`,
  primaryAction: { label: "Shop now", to: "/buy/" },
  lastReviewed: "2026-12-04",
  groups: [
    {
      id: "buying",
      heading: "Buying",
      items: [
        {
          id: "over-the-counter",
          question: "Can I buy over the counter?",
          answer: ["Yes. We keep a large quantity of stock on site. Items in stock can be collected immediately, in branch, with photo ID. Call us if you want to check a particular item."],
        },
        {
          id: "payment",
          question: "What forms of payment do you accept?",
          answer: [
            `${FACTS.paymentWhenBuying.value.join(", ")}. A ${CASH_HANDLING_FEE_PERCENT}% handling fee is shown for cash only.`,
            "Cash payments of €10,000 or more, including linked payments, are subject to anti-money-laundering rules and procedures.",
          ],
        },
        {
          id: "delivery",
          question: "Do you deliver?",
          answer: [FACTS.delivery.value, "Collect from any of our three branches with photo ID."],
          link: { label: "See our branches", to: "/locations/" },
        },
        {
          id: "how-long",
          question: "How long will it take to get my order?",
          answer: [FACTS.orderWait.value],
        },
        {
          id: "coins-or-bars",
          question: "Should I buy coins or bars?",
          answer: [
            "The coins and bars we supply are all investment grade. Each carries a premium above the spot price of the metal, set by availability, desirability, and mining, minting and refining costs.",
            "Coins typically carry a higher premium than bars.",
          ],
        },
        {
          id: "which-coins",
          question: "Which type of coins should I buy?",
          answer: [
            "This is a personal preference. Gold content in coins varies from 90% to 917/1000 to 999.9/1000. A coin with a lower gold content is not necessarily worth less: supply and demand also play a part.",
            "Our team can talk you through the coins we have and what may suit you.",
          ],
        },
        {
          id: "genuine",
          question: "How do I know my coins and bars are genuine?",
          answer: [
            "Everything we sell comes from the world’s leading refineries. Everything we buy, we test to check the gold or silver content and purity. Gold purchases come with an invoice stating that we have tested and verified them.",
          ],
        },
      ],
    },
    {
      id: "selling",
      heading: "Selling",
      items: [
        {
          id: "buyback",
          question: "Will you buy back my coins and bars?",
          answer: [FACTS.guaranteedBuyback.value, "We are also interested in buying precious metals you bought elsewhere."],
        },
        {
          id: "how-to-sell",
          question: "How do I sell to you?",
          answer: [
            "Bring your items to a branch for testing and verification. We agree a live price there and then.",
            FACTS.sellerPayment.value,
          ],
          link: { label: "Sell gold or silver", to: "/sell-gold/" },
        },
      ],
    },
    {
      id: "storage",
      heading: "Storage",
      items: [
        {
          id: "store-for-me",
          question: "Can you store my precious metals?",
          answer: [
            "Yes. You can rent a safe deposit box. It is in your name, and only you have access to it. You can keep other things in it too, not just precious metals.",
            "Boxes are run by Merrion Vaults, a separate company at the same premises.",
          ],
          link: { label: "About safe deposit boxes", to: "/safe-deposit-box/" },
        },
        {
          id: "safe",
          question: "How do I know my items are safe in a vault?",
          answer: [
            "The vault is purpose-built and was designed by security consultants. Our branches are protected by 24-hour CCTV and biometric security systems.",
            `The vault opens ${vaults.rows[0]!.days.toLowerCase()}, ${vaults.rows[0]!.time}, and is also open at weekends. ${vaults.note ?? ""}`.trim(),
          ],
        },
      ],
    },
    {
      id: "prices",
      heading: "Prices",
      items: [
        {
          id: "live-price-basis",
          question: "Are your prices based on the live bullion price?",
          answer: ["Yes. We take the live price and add or subtract the premium for the particular coin or bar."],
        },
        {
          id: "live-prices-on-site",
          question: "Does the website show live prices?",
          answer: ["Yes. Live spot prices are shown on this site in euro, and product prices follow them.", FACTS.priceNotice.value],
          link: { label: "See live prices", to: "/buy/" },
        },
      ],
    },
    {
      id: "company",
      heading: "Company",
      items: [
        {
          id: "owners",
          question: "Who owns Merrion Gold?",
          answer: [`${FACTS.company.value.legalName} (company number ${FACTS.company.value.companyNumber}) is owned by Séamus Fahy and David Walsh, who also own the safe deposit box company at the same premises.`],
          link: { label: "About Merrion Gold", to: "/about/" },
        },
      ],
    },
  ],
};

export const FAQ_QUESTION_COUNT = FAQ.groups.reduce((n, g) => n + g.items.length, 0);
