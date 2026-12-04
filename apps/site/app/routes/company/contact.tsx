import { Link } from "react-router";

import { ContactForm } from "../../components/contact-form";
import { PageBody, PageFrame, PageHero } from "../../components/page-parts";
import { FACTS } from "../../config/facts";
import { CONTACT } from "../../content/contact";
import { buildMeta } from "../../lib/seo";

export const meta = () => buildMeta({ title: CONTACT.seo.title, description: CONTACT.seo.description, path: CONTACT.path });

const link = "text-gold-text font-medium underline underline-offset-4";

export default function Contact() {
  const phone = FACTS.phone.value;
  const whatsapp = FACTS.whatsapp.value;
  const hours = FACTS.hours.goldOffice.value;
  return (
    <PageFrame>
      <PageHero h1={CONTACT.h1} intro={CONTACT.intro} action={CONTACT.primaryAction} />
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
                  <tr key={row.days} className="border-b last:border-b-0">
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
          <section aria-labelledby="branches">
            <h2 id="branches" className="text-2xl">
              Our branches
            </h2>
            <ul className="mt-4 space-y-2">
              {FACTS.branches.value.map((b) => (
                <li key={b.slug}>
                  <Link to={b.path} className={link}>
                    {b.name}
                  </Link>
                  <span className="text-muted-foreground block text-sm">{b.address.join(", ")}</span>
                </li>
              ))}
            </ul>
          </section>
          <p className="text-muted-foreground text-sm">
            {FACTS.company.value.legalName}. Company number <span className="tabular-nums">{FACTS.company.value.companyNumber}</span>. LEI <span className="tabular-nums">{FACTS.company.value.lei}</span>.
          </p>
        </div>
        <section id="message" aria-labelledby="form-heading" className="scroll-mt-6">
          <h2 id="form-heading" className="mb-4 text-2xl">
            {CONTACT.formHeading}
          </h2>
          <ContactForm content={CONTACT} />
        </section>
      </PageBody>
    </PageFrame>
  );
}
