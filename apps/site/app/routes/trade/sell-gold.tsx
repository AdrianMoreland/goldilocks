import { PageBody, PageFrame, PageHero } from "../../components/page-parts";
import { SellEstimator } from "../../components/sell-estimator";
import { FACTS } from "../../config/facts";
import { SELL_CONTACT, SELL_GOLD } from "../../content/sell-gold";
import { buildMeta } from "../../lib/seo";

export const meta = () => buildMeta({ title: SELL_GOLD.seo.title, description: SELL_GOLD.seo.description, path: SELL_GOLD.path });

export default function SellGold() {
  const phone = FACTS.phone.value;
  const whatsapp = FACTS.whatsapp.value;
  return (
    <PageFrame>
      <PageHero h1={SELL_GOLD.h1} intro={SELL_GOLD.intro} action={SELL_GOLD.primaryAction} />
      <PageBody className="flex flex-col gap-12">
        <SellEstimator />
        <div className="grid max-w-5xl gap-x-10 gap-y-8 md:grid-cols-2">
          {SELL_GOLD.sections.map((section) => (
            <section key={section.heading} id={section.id} className="scroll-mt-6">
              <h2 className="text-2xl leading-snug">{section.heading}</h2>
              {section.paragraphs?.map((text) => (
                <p key={text} className="mt-3 leading-7">
                  {text}
                </p>
              ))}
              {section.items && (
                <ul className="mt-3 list-disc space-y-2 pl-6 leading-7">
                  {section.items.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              )}
            </section>
          ))}
        </div>
        <p className="max-w-3xl leading-7">
          {SELL_CONTACT} Call{" "}
          <a href={`tel:${phone.tel}`} className="text-gold-text font-medium tabular-nums underline underline-offset-4">
            {phone.display}
          </a>{" "}
          or message us on{" "}
          <a href={whatsapp.href} className="text-gold-text font-medium underline underline-offset-4">
            WhatsApp
          </a>
          .
        </p>
      </PageBody>
    </PageFrame>
  );
}
