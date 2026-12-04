// Every fact that more than one page states, in one place. Each carries the date it was last checked against the
// owner's decisions and the live merriongold.ie, so a page never repeats a figure that has gone stale.
// Where the old merriongold.ie pages disagree, the owner's decision is used. Never fill a gap here by guessing:
// leave the fact out instead.
import { COMPANY } from "./company";
import { PRICE_NOTICE } from "./order-notices";

/** The public address of the site. Canonical links and Open Graph URLs are built from it. */
export const SITE_URL = "https://merrion.gold";

/** A shared fact: the value, when it was last reviewed (YYYY-MM-DD) and where it comes from. */
export interface Fact<T> {
  value: T;
  lastReviewed: string;
  source: string;
}

const fact = <T>(value: T, source: string, lastReviewed = "2026-12-04"): Fact<T> => ({ value, lastReviewed, source });

export interface HoursRow {
  /** For example "Monday to Friday". */
  days: string;
  /** For example "8:45 am to 6:00 pm", or "Closed". */
  time: string;
}

export interface HoursTable {
  /** The label shown above the table. */
  label: "Gold office" | "Merrion Vaults";
  rows: readonly HoursRow[];
  note?: string;
}

export interface BranchFact {
  slug: string;
  path: string;
  name: string;
  /** Address lines, one per line, ending with the postcode (Eircode). */
  address: readonly string[];
  /** Branch pages are only built for branches the owner has confirmed. */
  holdsGold: true;
}

export const FACTS = {
  phone: fact({ display: "+353 1 254 7901", tel: "+35312547901" }, "Owner decision: one format, +353 1 254 7901"),
  whatsapp: fact({ display: "+353 85 275 1841", href: COMPANY.whatsapp.href }, "merriongold.ie /contact/ (085 275 1841), written in the owner's phone format"),
  email: fact(COMPANY.email, "merriongold.ie /contact/"),
  company: fact({ legalName: COMPANY.legalName, companyNumber: COMPANY.companyNumber, lei: COMPANY.lei, founded: 2013 }, "merriongold.ie /contact/ (company number and LEI), /about/ (founded 2013)"),
  headOffice: fact(["Connaught House", "Basement Level -2", "1 Burlington Road", "Dublin 4", "D04 C5Y6"] as readonly string[], "merriongold.ie /contact/"),
  hours: {
    goldOffice: fact<HoursTable>(
      {
        label: "Gold office",
        rows: [
          { days: "Monday to Friday", time: "8:45 am to 6:00 pm" },
          { days: "Saturday and Sunday", time: "Closed" },
        ],
        note: "The latest entry is 15 minutes before closing.",
      },
      "Owner decision: gold office Monday to Friday. Times from the merriongold.ie home page footer (Burlington Road); not published per branch",
    ),
    vaults: fact<HoursTable>(
      {
        label: "Merrion Vaults",
        rows: [
          { days: "Monday to Friday", time: "8:45 am to 6:00 pm" },
          { days: "Saturday and Sunday", time: "Open by prearranged visit" },
        ],
        note: "Visits are by prearranged time.",
      },
      "Owner decision: same hours as the gold office on weekdays, and also open at weekends (weekend times not given); visits prearranged per merriongold.ie home page",
    ),
  },
  paymentWhenBuying: fact(["Bank transfer", "Card", "Cash"] as readonly string[], "Owner decision: bank transfer, card and cash only"),
  sellerPayment: fact("You are paid by bank transfer, from the same day up to 10 working days at most, depending on the amount.", "Owner decision 2026-12-04 (longer times for larger sums are advised in person, not published)"),
  guaranteedBuyback: fact("We guarantee to buy back anything we have sold. We test every item, and its condition can affect the payment.", "Owner decision 2026-12-04; merriongold.ie /faq/ (question 10)"),
  vatFree: {
    gold: fact("Investment gold is VAT-free in Ireland.", "merriongold.ie /vat-free-silver/ and llms.txt"),
    silver: fact("Silver held in bonded storage is VAT-free, with a storage charge of 1% a year of the stored value, billed quarterly. Silver you collect carries VAT.", "Owner decision 2026-12-04; merriongold.ie /vat-free-silver/"),
  },
  priceNotice: fact(PRICE_NOTICE, "docs/adr/0003 order notices"),
  branches: fact<readonly BranchFact[]>(
    [
      { slug: "dublin-burlington-road", path: "/locations/dublin-burlington-road/", name: "Dublin, Burlington Road", address: ["Connaught House", "Basement Level -2", "1 Burlington Road", "Dublin 4", "D04 C5Y6"], holdsGold: true },
      { slug: "dublin-blanchardstown", path: "/locations/dublin-blanchardstown/", name: "Dublin, Blanchardstown", address: ["Blanchardstown Corporate Park 2", "Ballycoolen", "Dublin 15", "D15 WVK1"], holdsGold: true },
      { slug: "cork", path: "/locations/cork/", name: "Cork", address: ["Fota Retail Park", "Killacloyne", "Co. Cork", "T45 N208"], holdsGold: true },
    ],
    "Owner decision: every branch holds gold; branches are Burlington Road, Blanchardstown and Cork. Addresses from merriongold.ie /locations/. The UK and Spain branches are undecided and are not listed",
  ),
  orderWait: fact("Items in stock can be collected immediately. Items that need to be ordered can take up to 4 weeks, and may be ready sooner.", "Owner decision 2026-12-04"),
  delivery: fact("Collection only, in branch. We do not deliver.", "Owner decision 2026-12-04"),
  vaultsUrl: fact(COMPANY.vaultsUrl, "merriongold.ie footer"),
} as const;

/** The list of facts that carry a review date, for the facts test and for a future "stale facts" check. */
export function allFacts(): Fact<unknown>[] {
  const out: Fact<unknown>[] = [];
  const walk = (node: unknown) => {
    if (node && typeof node === "object") {
      if ("lastReviewed" in node && "value" in node) out.push(node as Fact<unknown>);
      else Object.values(node).forEach(walk);
    }
  };
  walk(FACTS);
  return out;
}

/** A map search for an address, so a branch page can link to the map without embedding one. */
export const mapUrl = (lines: readonly string[]) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`Merrion Gold, ${lines.join(", ")}`)}`;
