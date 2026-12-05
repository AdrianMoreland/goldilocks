import { LocationCards } from "../../components/blocks/location-cards";
import { InfoHero } from "../../components/info-page";
import { PageFrame } from "../../components/page-parts";
import { FACTS, mapUrl } from "../../config/facts";
import { LOCATIONS } from "../../content/locations";
import { buildMeta } from "../../lib/seo";

export const meta = () => buildMeta({ title: LOCATIONS.seo.title, description: LOCATIONS.seo.description, path: LOCATIONS.path });

export default function Page() {
  return (
    <PageFrame>
      <InfoHero eyebrow="Branches" h1={LOCATIONS.h1} intro={LOCATIONS.intro} action={LOCATIONS.primaryAction} />
      <LocationCards
        heading="Dublin and Cork"
        contact={{ email: FACTS.email.value, action: { label: `Call ${FACTS.phone.value.display}`, href: `tel:${FACTS.phone.value.tel}` } }}
        hours={FACTS.hours.goldOffice.value}
        locations={FACTS.branches.value.map((b) => ({ name: b.name, address: b.address, to: b.path, directionsUrl: mapUrl(b.address) }))}
      />
    </PageFrame>
  );
}
