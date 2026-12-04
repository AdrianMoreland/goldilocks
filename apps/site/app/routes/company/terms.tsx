import { LegalPage } from "../../components/legal-page";
import { TERMS } from "../../content/terms";
import { buildMeta } from "../../lib/seo";

export const meta = () => buildMeta({ title: TERMS.seo.title, description: TERMS.seo.description, path: TERMS.path });

export default function Page() {
  return <LegalPage page={TERMS} />;
}
