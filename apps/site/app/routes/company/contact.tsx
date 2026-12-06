import { ContactForm } from "../../components/contact-form";
import { LocationCards } from "../../components/blocks/location-cards";
import { InfoHero } from "../../components/info-page";
import { PageBody, PageFrame } from "../../components/page-parts";
import { FACTS, mapUrl } from "../../config/facts";
import { CONTACT } from "../../content/contact";
import { buildMeta } from "../../lib/seo";

export const meta = () => buildMeta({ title: CONTACT.seo.title, description: CONTACT.seo.description, path: CONTACT.path });

const link = "text-gold-text font-medium underline underline-offset-4 tap";

export default function Contact() {
  const phone = FACTS.phone.value;
  const whatsapp = FACTS.whatsapp.value;
  const hours = FACTS.hours.goldOffice.value;
  return (
    <PageFrame>
      <InfoHero eyebrow="Contact" h1={CONTACT.h1} intro={CONTACT.intro} action={CONTACT.primaryAction}>
        <a href={`mailto:${FACTS.email.value}`} className="focus-visible:ring-ring/50 inline-flex min-h-11 items-center text-sm font-medium hover:underline focus-visible:ring-[3px] focus-visible:outline-hidden">
          {FACTS.email.value}
        </a>
      </InfoHero>
      <PageBody className="grid gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <div className="flex flex-col gap-10">
          <section aria-labelledby="reach-us">
            <h2 id="reach-us" className="text-2xl">
              Reach us
            </h2>
            <ul className="mt-4 space-y-2 leading-7">
              <li>
                Phone:{" "}
                <a href={`tel:${phone.tel}`} className={`${link} tabular-nums`}>
                  {phone.display}
                </a>
              </li>
              <li>
                WhatsApp:{" "}
                <a href={whatsapp.href} className={`${link} tabular-nums`}>
                  {whatsapp.display}
                </a>
              </li>
              <li>
                Email:{" "}
                <a href={`mailto:${FACTS.email.value}`} className={link}>
                  {FACTS.email.value}
                </a>
              </li>
            </ul>
          </section>
          <section aria-labelledby="head-office">
            <h2 id="head-office" className="text-2xl">
              Head office
            </h2>
            <address className="mt-4 leading-7 not-italic">
              <span className="block">{FACTS.company.value.legalName}</span>
              {FACTS.headOffice.value.map((line) => (
                <span key={line} className="block">
                  {line}
                </span>
              ))}
            </address>
          </section>
          <section aria-labelledby="hours">
            <h2 id="hours" className="text-2xl">
              Opening hours
            </h2>
            <table className="mt-3 w-full max-w-sm text-sm">
              <caption className="sr-only">Opening hours, {hours.label}</caption>
              <tbody>
                {hours.rows.map((row) => (
                  <tr key={row.days} className="border-hairline border-b last:border-b-0">
                    <th scope="row" className="py-2 pr-4 text-left font-medium">
                      {row.days}
                    </th>
                    <td className="py-2 text-right tabular-nums">{row.time}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {hours.note && <p className="text-muted-foreground mt-2 text-xs">{hours.note}</p>}
          </section>
          <p className="text-muted-foreground text-sm">
            {FACTS.company.value.legalName}. Company number <span className="tabular-nums">{FACTS.company.value.companyNumber}</span>. LEI <span className="tabular-nums">{FACTS.company.value.lei}</span>.
          </p>
        </div>
        <section id="message" aria-labelledby="form-heading" className="bg-panel border-hairline h-fit scroll-mt-6 rounded-2xl border p-5 sm:p-6">
          <h2 id="form-heading" className="mb-4 text-2xl">
            {CONTACT.formHeading}
          </h2>
          <ContactForm content={CONTACT} />
        </section>
      </PageBody>
      <LocationCards heading="Our branches" contact={{ email: FACTS.email.value, action: { label: `Call ${phone.display}`, href: `tel:${phone.tel}` } }} hours={hours} locations={FACTS.branches.value.map((b) => ({ name: b.name, address: b.address, to: b.path, directionsUrl: mapUrl(b.address) }))} />
    </PageFrame>
  );
}
