import { InfoPage } from "../../components/info-page";
import { VAT_FREE_SILVER } from "../../content/vat-free-silver";
import { buildMeta } from "../../lib/seo";

export const meta = () => buildMeta({ title: VAT_FREE_SILVER.seo.title, description: VAT_FREE_SILVER.seo.description, path: VAT_FREE_SILVER.path });

export default function VatFreeSilver() {
  return <InfoPage page={VAT_FREE_SILVER} eyebrow="Silver" />;
}
