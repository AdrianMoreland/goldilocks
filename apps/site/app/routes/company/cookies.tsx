import { LegalPage } from "../../components/legal-page";
import { COOKIES } from "../../content/cookies";
import { buildMeta } from "../../lib/seo";

export const meta = () => buildMeta({ title: COOKIES.seo.title, description: COOKIES.seo.description, path: COOKIES.path });

export default function Page() {
  return <LegalPage page={COOKIES} />;
}
