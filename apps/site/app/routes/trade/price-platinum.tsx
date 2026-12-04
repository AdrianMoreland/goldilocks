import { MetalPricePage } from "../../components/metal-price-page";
import { METAL_PRICES } from "../../content/prices";
import { buildMeta } from "../../lib/seo";

const page = METAL_PRICES.platinum;
export const meta = () => buildMeta({ title: page.seo.title, description: page.seo.description, path: page.path });

export default function PricePlatinum() {
  return <MetalPricePage metal="platinum" />;
}
