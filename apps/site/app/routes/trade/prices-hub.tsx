import { HubPage } from "../../components/hub-page";
import { PRICES_HUB } from "../../content/prices";
import { buildMeta } from "../../lib/seo";

export const meta = () => buildMeta({ title: PRICES_HUB.seo.title, description: PRICES_HUB.seo.description, path: PRICES_HUB.path });

export default function PricesHub() {
  return <HubPage page={PRICES_HUB} />;
}
