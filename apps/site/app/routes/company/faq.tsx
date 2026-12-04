import { FaqPage } from "../../components/faq-page";
import { FAQ } from "../../content/faq";
import { buildMeta } from "../../lib/seo";

export const meta = () => buildMeta({ title: FAQ.seo.title, description: FAQ.seo.description, path: FAQ.path });

export default function Page() {
  return <FaqPage page={FAQ} />;
}
