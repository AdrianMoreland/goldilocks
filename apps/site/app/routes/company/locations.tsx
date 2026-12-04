import { HubPage } from "../../components/hub-page";
import { LOCATIONS } from "../../content/locations";
import { buildMeta } from "../../lib/seo";

export const meta = () => buildMeta({ title: LOCATIONS.seo.title, description: LOCATIONS.seo.description, path: LOCATIONS.path });

export default function Page() {
  return <HubPage page={LOCATIONS} />;
}
