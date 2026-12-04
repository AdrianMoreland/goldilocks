import { LegalPage } from "../../components/legal-page";
import { PRIVACY } from "../../content/privacy";
import { buildMeta } from "../../lib/seo";

export const meta = () => buildMeta({ title: PRIVACY.seo.title, description: PRIVACY.seo.description, path: PRIVACY.path });

export default function Page() {
  return <LegalPage page={PRIVACY} />;
}
