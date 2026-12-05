import { HowItWorks } from "../../components/blocks/how-it-works";
import { PageBody, PageFrame } from "../../components/page-parts";
import { SellEstimator } from "../../components/sell-estimator";
import { FACTS } from "../../config/facts";
import { SELL_CONTACT, SELL_GOLD } from "../../content/sell-gold";
import { buildMeta } from "../../lib/seo";

export const meta = () => buildMeta({ title: SELL_GOLD.seo.title, description: SELL_GOLD.seo.description, path: SELL_GOLD.path });

/** The three sections that describe the sale in order become the "how selling works" steps; the rest stay as text. */
const STEP_IDS = ["what-to-bring", "how-priced", "how-paid"];
const steps = STEP_IDS.map((id) => SELL_GOLD.sections.find((s) => s.id === id)!).map((s) => ({ title: s.heading, text: (s.paragraphs ?? []).join(" ") }));
const otherSections = SELL_GOLD.sections.filter((s) => !STEP_IDS.includes(s.id ?? ""));

export default function SellGold() {
  const phone = FACTS.phone.value;
  const whatsapp = FACTS.whatsapp.value;
  return (
    // The estimator has its own bottom bar on a phone, so the cart bar steps aside on this page.
    <PageFrame cartBar={false}>
      <SellEstimator />
      <HowItWorks heading="How selling works" steps={steps} />
      <PageBody className="flex flex-col gap-10">
        <div className="grid max-w-5xl gap-x-10 gap-y-8 md:grid-cols-2">
          {otherSections.map((section) => (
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
