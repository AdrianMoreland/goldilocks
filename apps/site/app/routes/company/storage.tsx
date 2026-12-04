import { ContentPage } from "../../components/content-page";
import { STORAGE } from "../../content/storage";
import { buildMeta } from "../../lib/seo";

export const meta = () => buildMeta({ title: STORAGE.seo.title, description: STORAGE.seo.description, path: STORAGE.path });

export default function Storage() {
  return <ContentPage page={STORAGE} />;
}
