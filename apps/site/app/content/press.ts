import { FACTS } from "../config/facts";
import type { ContentPageContent } from "./types";

export interface PressLink {
  href: string;
  /** Only where the article’s own address shows it. */
  year?: number;
  /** For example "podcast". */
  kind?: string;
}

export interface PressEntry {
  publisher: string;
  links: readonly PressLink[];
}

// The articles linked from the merriongold.ie /media/ page, grouped by publisher. The live page shows images only,
// with no headlines, so the publisher is read from the address and no headline is written here.
export const PRESS: readonly PressEntry[] = [
  { publisher: "The Irish Times", links: [{ href: "https://www.irishtimes.com/business/personal-finance/irish-buying-more-gold-to-safeguard-wealth-against-covid-impact-1.4456700" }, { href: "https://www.irishtimes.com/business/financial-services/coronavirus-sparks-a-rush-for-gold-and-safety-deposit-boxes-1.4205972" }] },
  { publisher: "Independent.ie", links: [{ href: "https://www.independent.ie/business/world/merrion-vaults-aims-for-us-gold-rush-in-5m-plan-39084283.html" }, { href: "https://www.independent.ie/business/irish/merrion-vaults-founders-in-glasgow-move-34491603.html" }] },
  { publisher: "RTÉ News", links: [{ href: "https://www.rte.ie/news/business/2018/1203/1014755-gold-stoorage/", year: 2018 }] },
  { publisher: "Bloomberg", links: [{ href: "https://www.bloomberg.com/news/articles/2015-06-29/greeks-offered-cash-boxes-in-dublin-as-ireland-spies-opportunity", year: 2015 }, { href: "https://www.bnnbloomberg.ca/world-s-rich-are-stuggling-to-get-hold-of-gold-in-crazy-moment-1.1412130" }, { href: "https://finance.yahoo.com/news/world-rich-stuggling-hold-gold-141957808.html" }] },
  { publisher: "BBC News", links: [{ href: "https://www.bbc.com/news/uk-northern-ireland-46424940" }] },
  { publisher: "Sky News", links: [{ href: "https://news.sky.com/story/northern-irish-savers-buying-gold-amid-fears-of-sterling-collapse-after-brexit-11593769" }] },
  { publisher: "France 24", links: [{ href: "https://www.france24.com/en/20190119-brexit-bullion-fear-no-deal-triggers-irish-gold-rush", year: 2019 }] },
  { publisher: "Newstalk", links: [{ href: "https://www.newstalk.com/podcasts/down-to-business/seamus-fahy-merrion-vaults", kind: "podcast" }] },
  { publisher: "The Herald (Scotland)", links: [{ href: "https://www.heraldscotland.com/news/18302531.safe-deposit-firm-opens-edinburgh-rise-break-ins/" }] },
  { publisher: "The Irish News", links: [{ href: "https://www.irishnews.com/business/2023/05/23/news/james_bond-style_safe_deposit_vault_opens_in_belfast-3295777/", year: 2023 }] },
  { publisher: "Bristol Post", links: [{ href: "https://www.bristolpost.co.uk/news/bristol-news/inside-james-bond-style-safe-7672846" }] },
  { publisher: "News Letter", links: [{ href: "https://www.newsletter.co.uk/business/the-vaults-group-opens-new-safe-deposit-box-facility-in-belfast-following-ps1m-investment-creating-10-jobs-4152073" }] },
];

/** The label of one article link: "Article", "Article 2", "Article, 2018" or "Podcast". */
export function pressLinkLabel(entry: PressEntry, index: number): string {
  const link = entry.links[index]!;
  const base = link.kind ? link.kind.charAt(0).toUpperCase() + link.kind.slice(1) : entry.links.length > 1 ? `Article ${index + 1}` : "Article";
  return link.year ? `${base}, ${link.year}` : base;
}

export const PRESS_PAGE: ContentPageContent = {
  path: "/about/press/",
  seo: {
    title: "Merrion Gold in the media",
    description: "Newspaper, radio and television coverage of Merrion Gold since 2013, with links to each article.",
  },
  h1: "Merrion Gold in the media",
  intro: "Since 2013 we have been covered by national newspapers, news channels and radio in Ireland and Britain, and by international publications such as Bloomberg.",
  primaryAction: { label: "Contact", to: "/contact/" },
  lastReviewed: "2026-12-04",
  sections: [],
  aside: {
    heading: "Press and media enquiries",
    lines: [`Phone: ${FACTS.phone.value.display}`, `Email: ${FACTS.email.value}`],
  },
};
