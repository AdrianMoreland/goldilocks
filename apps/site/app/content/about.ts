import { FACTS } from "../config/facts";
import type { ContentPageContent } from "./types";

const company = FACTS.company.value;
const phone = FACTS.phone.value;
const whatsapp = FACTS.whatsapp.value;

// Rewritten from the merriongold.ie /about/ page and the owner decisions (2026-12-04). UK and Spain offices are not
// listed: the owner has not confirmed them. The safe deposit box company is described, not named (not a Merrion Vaults page).
export const ABOUT: ContentPageContent = {
  path: "/about/",
  seo: {
    title: "About Merrion Gold",
    description: "Merrion Gold is an Irish-owned dealer in gold, silver, platinum and palladium, founded in 2013 with branches in Dublin and Cork.",
  },
  h1: "About Merrion Gold",
  intro: `An Irish-owned dealer in gold, silver, platinum and palladium, trading since ${company.founded}.`,
  primaryAction: { label: "Contact", to: "/contact/" },
  lastReviewed: "2026-12-04",
  sections: [
    {
      id: "story",
      heading: "Our story",
      paragraphs: [
        `Merrion Gold was founded in ${company.founded} by Séamus Fahy and David Walsh. That year they opened a safe deposit box business in Dublin. With a purpose-built vault and a trading background, selling bullion was a natural next step.`,
        "Today we have three branches: Dublin (Burlington Road), Dublin (Blanchardstown) and Cork. A separate safe deposit box company, with the same owners, runs from the same premises.",
      ],
    },
    {
      id: "what-we-do",
      heading: "What we do",
      items: [
        "Sell gold, silver, platinum and palladium bars and coins at prices based on the live spot rate.",
        "Buy gold and silver from you. We test every item, and we also buy metal bought elsewhere.",
        FACTS.guaranteedBuyback.value,
        FACTS.delivery.value,
      ],
    },
    {
      id: "directors",
      heading: "The directors",
      paragraphs: [
        "Séamus Fahy studied business at the University of Limerick and built a career trading oil and gas, including a role as senior gasoline trader at ConocoPhillips in London. He later moved into commodities and property, and set up Voltaire Diamonds in 2008.",
        "David Walsh studied finance at University College Cork. In 1999 he set up City Box, now the UK and Ireland’s largest mall media company.",
      ],
    },
    {
      id: "company-details",
      heading: "Company details",
      items: [
        `Company name: ${company.legalName}`,
        `Company number: ${company.companyNumber}`,
        `Legal Entity Identifier (LEI): ${company.lei}`,
        `Founded: ${company.founded}`,
        `Head office: ${FACTS.headOffice.value.join(", ")}`,
      ],
    },
  ],
  aside: {
    heading: "Talk to us",
    lines: [`Phone: ${phone.display}`, `WhatsApp: ${whatsapp.display}`, `Email: ${FACTS.email.value}`],
  },
};
