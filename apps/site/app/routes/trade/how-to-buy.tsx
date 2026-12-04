import { ContentPage } from "../../components/content-page";
import { HOW_TO_BUY } from "../../content/how-to-buy";
import { buildMeta } from "../../lib/seo";

export const meta = () => buildMeta({ title: HOW_TO_BUY.seo.title, description: HOW_TO_BUY.seo.description, path: HOW_TO_BUY.path });

export default function HowToBuy() {
  return <ContentPage page={HOW_TO_BUY} />;
}
