import { ContentPage } from "../../components/content-page";
import { ABOUT } from "../../content/about";
import { buildMeta } from "../../lib/seo";

export const meta = () => buildMeta({ title: ABOUT.seo.title, description: ABOUT.seo.description, path: ABOUT.path });

export default function About() {
  return <ContentPage page={ABOUT} />;
}
