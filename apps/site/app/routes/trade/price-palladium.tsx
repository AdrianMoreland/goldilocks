import { MetalPricePage } from "../../components/metal-price-page";
import { METAL_PRICES } from "../../content/prices";
import { buildMeta } from "../../lib/seo";

const page = METAL_PRICES.palladium;
export const meta = () => buildMeta({ title: page.seo.title, description: page.seo.description, path: page.path });

export default function PricePalladium() {
  return <MetalPricePage metal="palladium" />;
}
