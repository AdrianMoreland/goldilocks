import { FACTS } from "../config/facts";
import type { ContentPageContent } from "./types";

// Rewritten from merriongold.ie /vat-free-silver/ (2026-12-04). The old page states the storage fee as 0.25% of value
// each quarter; the owner's decision, 1% a year charged quarterly, is used (the two amounts are equal over a year).
export const VAT_FREE_SILVER: ContentPageContent = {
  path: "/vat-free-silver/",
  seo: {
    title: "VAT-free silver: bonded storage in Zurich",
    description: "Buy silver without VAT by keeping it in a bonded warehouse in Zurich. Storage is 1% a year, charged quarterly. VAT applies if you collect it.",
  },
  h1: "VAT-free silver in bonded storage",
  intro: "Silver bars and coins carry VAT in Ireland. Held in a bonded warehouse in Zurich, silver stays VAT-free for as long as it stays there.",
  primaryAction: { label: "Contact us", to: "/contact/" },
  lastReviewed: "2026-12-04",
  aside: {
    heading: "Talk to us first",
    lines: ["VAT-free silver is arranged with our team and is not an ordinary shop item.", `Call ${FACTS.phone.value.display} or email ${FACTS.email.value}.`],
  },
  sections: [
    {
      id: "how-it-works",
      heading: "How it works",
      paragraphs: [
        "You buy silver through Merrion Gold. It is stored for you in a bonded warehouse in Zurich, Switzerland, a secure facility with a global reputation.",
        "While the silver stays in the warehouse, no VAT is charged on it.",
      ],
    },
    {
      id: "costs",
      heading: "What it costs to store",
      paragraphs: [FACTS.vatFree.silver.value],
    },
    {
      id: "vat-on-collection",
      heading: "If you collect it",
      paragraphs: ["VAT applies once silver leaves the bonded warehouse in Zurich. If you want to take it, we can arrange for it to be brought from Zurich to our premises in Dublin, and VAT is charged on it at that point. It is no longer VAT-free once it has left Zurich."],
    },
    {
      id: "selling",
      heading: "Selling it back",
      paragraphs: ["You can sell the silver back to Merrion Gold at any time without it leaving the warehouse, so VAT never has to be paid."],
    },
    {
      id: "allocated",
      heading: "Allocated and audited",
      items: [
        "Your silver is fully allocated in your name. We offer no paper silver.",
        "Our holdings are audited every year, and we can give you a signed copy of the independent auditor's report as evidence of storage.",
      ],
    },
    {
      id: "example",
      heading: "A worked example",
      paragraphs: [
        "This example uses round numbers to show the arithmetic. It is not a quote, and it does not describe any real price or holding.",
        "Say your silver in storage is worth €10,000. The storage charge is 1% of that a year, which is €100 a year, charged quarterly: about €25 each quarter. If the value changes, so does the charge.",
        "If you later collect the silver, VAT is added to it at that point. If you sell it back while it is in the warehouse, no VAT is paid.",
      ],
    },
  ],
};
