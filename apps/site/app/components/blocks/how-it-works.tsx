import { Link } from "react-router";

export interface Step {
  title: string;
  text: string;
}

/**
 * Three (or more) numbered steps in a strip (reui how-it-works-1 pattern): a gold numeral, a connecting hairline
 * on wide screens, then title and text. An optional link sits underneath.
 */
export function HowItWorks({ heading, steps, link }: { heading: string; steps: readonly Step[]; link?: { label: string; to: string } }) {
  return (
    <section aria-labelledby="how-it-works" className="bg-panel px-4 py-12 sm:px-6 sm:py-16 lg:px-8 xl:px-20">
      <div className="mx-auto max-w-[1312px]">
        <h2 id="how-it-works" className="max-w-xl text-3xl sm:text-4xl">
          {heading}
        </h2>
        <ol className="mt-10 grid gap-8 md:grid-cols-3 md:gap-0">
          {steps.map((step, i) => (
            <li key={step.title} className="relative md:pr-8">
              <div className="flex items-center gap-4">
                <span aria-hidden="true" className="bg-gold-soft text-gold-text border-gold/30 font-heading flex size-11 shrink-0 items-center justify-center rounded-full border text-lg tabular-nums">
                  {i + 1}
                </span>
                {/* The line between steps (wide screens only). */}
                {i < steps.length - 1 && <span aria-hidden="true" className="bg-hairline hidden h-px flex-1 md:block" />}
              </div>
              <h3 className="mt-4 text-lg">
                <span className="sr-only">Step {i + 1}: </span>
                {step.title}
              </h3>
              <p className="text-muted-foreground mt-2 text-sm leading-6">{step.text}</p>
            </li>
          ))}
        </ol>
        {link && (
          <Link to={link.to} className="text-gold-text focus-visible:ring-ring/50 mt-8 inline-flex min-h-11 items-center font-medium underline underline-offset-4 focus-visible:ring-[3px] focus-visible:outline-hidden">
            {link.label}
          </Link>
        )}
      </div>
    </section>
  );
}
