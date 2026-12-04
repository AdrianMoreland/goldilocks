import { FACTS } from "../config/facts";
import type { ContentPageContent } from "./types";

const vaults = FACTS.hours.vaults.value;

// Rewritten from the merriongold.ie /safe-deposit-box/ page, its branch pages and the home page (2026-12-04).
export const STORAGE: ContentPageContent = {
  path: "/safe-deposit-box/",
  seo: {
    title: "Safe deposit boxes in Dublin",
    description: "Keep gold, silver and other valuables in your own safe deposit box in a purpose-built vault. Boxes are run by Merrion Vaults, at the same premises as Merrion Gold.",
  },
  h1: "Safe deposit boxes",
  intro: "Keep what you buy, and anything else of value, in your own box in a purpose-built vault. Rental is from less than €5 per week.",
  primaryAction: { label: "Go to Merrion Vaults", to: FACTS.vaultsUrl.value, external: true },
  lastReviewed: "2026-12-04",
  sections: [
    {
      id: "what-a-box-is-for",
      heading: "What a safe deposit box is for",
      paragraphs: [
        "A box is a private space in a vault, in your name, that only you can open. You can store as much as the box will hold. The rental is a set fee, not a percentage of what you keep in it.",
        "Many customers store the gold and silver they buy from us. You can equally collect it and keep it somewhere else.",
      ],
    },
    {
      id: "typical-items",
      heading: "What people keep in a box",
      items: ["Cash", "Jewellery", "Gold and silver bullion", "Fine art", "Family heirlooms", "Memory devices", "Antiques", "Title deeds and other documents"],
    },
    {
      id: "security",
      heading: "Security",
      paragraphs: ["The vault is purpose-built and was designed by security consultants. Our branches are protected by 24-hour CCTV surveillance and biometric security systems."],
    },
    {
      id: "who-runs-the-boxes",
      heading: "Who runs the boxes",
      paragraphs: [
        "Safe deposit boxes are run by Merrion Vaults, a separate company at the same premises as Merrion Gold, with the same owners. To rent a box or arrange a visit, use the button above to go to their website.",
        `Visits are by prearranged time. The vault opens ${vaults.rows[0]!.days.toLowerCase()}, ${vaults.rows[0]!.time}, and is also open at weekends.`,
      ],
    },
  ],
  aside: {
    heading: "Buying to store?",
    lines: ["Collect your order in branch with photo ID, then take it to your box.", FACTS.delivery.value],
  },
};
