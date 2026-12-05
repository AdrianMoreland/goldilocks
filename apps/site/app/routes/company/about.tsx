import { InfoPage } from "../../components/info-page";
import { FACTS } from "../../config/facts";
import { ABOUT } from "../../content/about";
import { buildMeta } from "../../lib/seo";

export const meta = () => buildMeta({ title: ABOUT.seo.title, description: ABOUT.seo.description, path: ABOUT.path });

// Only figures that are facts: years trading, branches, metals.
const stats = () => [
  { value: new Date().getFullYear() - FACTS.company.value.founded, label: `years trading since ${FACTS.company.value.founded}` },
  { value: FACTS.branches.value.length, label: "branches in Dublin and Cork" },
  { value: 4, label: "metals: gold, silver, platinum and palladium" },
];

export default function About() {
  return <InfoPage page={ABOUT} eyebrow="About us" stats={stats()} statsLabel="Merrion Gold in figures" />;
}
