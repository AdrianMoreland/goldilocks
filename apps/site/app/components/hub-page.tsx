import { Link } from "react-router";

import type { HubPageContent } from "../content/types";
import { PageBody, PageFrame, PageHero } from "./page-parts";

/** An index page: h1, intro, one primary action and a grid of cards that lead to the pages below it. */
export function HubPage({ page }: { page: HubPageContent }) {
  return (
    <PageFrame>
      <PageHero h1={page.h1} intro={page.intro} action={page.primaryAction} />
      <PageBody>
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {page.cards.map((card) => (
            <li key={card.to} className="bg-card hover:border-gold-text focus-within:border-gold-text relative rounded-lg border p-5 transition-colors">
              <h2 className="text-xl">
                {/* The whole card is the link: its stretched ::after covers it. */}
                <Link to={card.to} className="after:absolute after:inset-0 focus-visible:outline-none">
                  {card.title}
                </Link>
              </h2>
              <p className="text-muted-foreground mt-2 text-sm leading-6">{card.text}</p>
            </li>
          ))}
        </ul>
      </PageBody>
    </PageFrame>
  );
}
