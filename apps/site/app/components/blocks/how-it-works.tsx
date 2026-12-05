import { Link } from "react-router";
import { Button } from "@goldilocks/ui/button";

import { ArrowRight } from "../icons";

export interface Step {
  title: string;
  text: string;
}

export interface HowItWorksProps {
  /** The small label pill above the heading. */
  eyebrow?: string;
  heading: string;
  description?: string;
  steps: readonly Step[];
  /** One button, top right. */
  link?: { label: string; to: string };
}

/**
 * How it works (reui how-it-works-1): one bordered card. The top holds a label pill, the heading, a short
 * description and a button; under a hairline, the steps sit side by side, each a numbered tile beside its title
 * and text, divided by hairlines (stacked on a phone).
 */
export function HowItWorks({ eyebrow, heading, description, steps, link }: HowItWorksProps) {
  return (
    <section aria-labelledby="how-it-works" className="px-4 py-10 sm:px-6 sm:py-14 lg:px-8 xl:px-20">
      <div className="bg-card border-hairline mx-auto max-w-[1312px] overflow-hidden rounded-3xl border">
        <div className="p-6 sm:p-8">
          {eyebrow && <p className="border-hairline bg-background inline-flex min-h-8 items-center rounded-full border px-3 text-xs font-medium">{eyebrow}</p>}
          <h2 id="how-it-works" className={`${eyebrow ? "mt-4" : ""} text-3xl sm:text-4xl`}>
            {heading}
          </h2>
          <div className="mt-4 flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
            {description && <p className="text-muted-foreground max-w-xl text-base leading-7">{description}</p>}
            {link && (
              <Button asChild className="h-11 shrink-0 self-start rounded-lg px-5 sm:self-auto">
                <Link to={link.to}>
                  {link.label}
                  <ArrowRight />
                </Link>
              </Button>
            )}
          </div>
        </div>
        <ol className="border-hairline grid divide-y border-t md:grid-cols-3 md:divide-x md:divide-y-0">
          {steps.map((step, i) => (
            <li key={step.title} className="flex items-start gap-4 p-6 sm:px-8">
              <span aria-hidden="true" className="bg-background border-hairline ring-foreground/5 font-heading flex size-9 shrink-0 items-center justify-center rounded-md border text-base tabular-nums shadow-xs ring-4">
                {i + 1}
              </span>
              <div>
                <h3 className="text-base">
                  <span className="sr-only">Step {i + 1}: </span>
                  {step.title}
                </h3>
                <p className="text-muted-foreground mt-1 text-sm leading-6">{step.text}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
