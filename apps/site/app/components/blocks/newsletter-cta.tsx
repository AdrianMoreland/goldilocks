import { useId, useState } from "react";
import { Link } from "react-router";
import { Button } from "@goldilocks/ui/button";
import { Input } from "@goldilocks/ui/input";

import { suggestEmailFix } from "../../lib/email-typo";
import { newsletterMailto, validateNewsletter, type NewsletterErrors, type NewsletterValues } from "../../lib/mailto";

const EMPTY: NewsletterValues = { name: "", email: "", consent: false };

export interface NewsletterCtaProps {
  heading: string;
  text: string;
  /** Shown after sign-up. */
  successText: string;
  /** "panel" is a full-width band; "compact" is a stacked form for the footer. */
  variant?: "panel" | "compact";
  /** The compact form has no heading of its own when the footer supplies one. */
  headingLevel?: 2 | 3;
  id?: string;
}

/**
 * Newsletter call to action (devl newsletter-cta pattern): a form that catches a mistyped mail domain ("Did you
 * mean ann@gmail.com?") and, once sent, morphs into a thank-you. Validation and the sign-up email come from
 * lib/mailto; until a mailing service exists, signing up opens the visitor's email app.
 */
export function NewsletterCta({ heading, text, successText, variant = "panel", headingLevel = 2, id }: NewsletterCtaProps) {
  const uid = useId();
  const [values, setValues] = useState(EMPTY);
  const [errors, setErrors] = useState<NewsletterErrors>({});
  const [sent, setSent] = useState(false);
  const fid = (f: keyof NewsletterValues) => `${uid}-${f}`;
  const set = <K extends keyof NewsletterValues>(k: K, v: NewsletterValues[K]) => setValues((s) => ({ ...s, [k]: v }));
  const invalid = (f: keyof NewsletterValues) => (errors[f] ? { "aria-invalid": true, "aria-describedby": `${fid(f)}-error` } : {});
  const typoFix = suggestEmailFix(values.email);
  const compact = variant === "compact";
  const Heading = headingLevel === 2 ? "h2" : "h3";

  const onSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const found = validateNewsletter(values);
    setErrors(found);
    const first = (Object.keys(found) as (keyof NewsletterValues)[])[0];
    if (first) {
      document.getElementById(fid(first))?.focus();
      return;
    }
    window.location.href = newsletterMailto(values);
    setSent(true);
  };

  const field = (name: "name" | "email", label: string, type: string, autoComplete: string) => (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={fid(name)} className="text-sm font-medium">{label}</label>
      <Input id={fid(name)} name={name} type={type} autoComplete={autoComplete} value={values[name]} onChange={(e) => set(name, e.target.value)} className="h-11 bg-background" {...invalid(name)} />
      {errors[name] && <p id={`${fid(name)}-error`} className="text-destructive text-sm">{errors[name]}</p>}
    </div>
  );

  return (
    <section id={id} aria-labelledby={`${uid}-heading`} className={compact ? "" : "bg-inverse text-inverse-foreground rounded-3xl px-6 py-10 sm:px-12 sm:py-14"}>
      <div className={compact ? "" : "mx-auto grid max-w-5xl gap-8 lg:grid-cols-[1fr_1.1fr] lg:items-center"}>
        <div>
          <Heading id={`${uid}-heading`} className={compact ? "text-foreground text-sm font-semibold" : "font-heading text-3xl sm:text-4xl"}>{heading}</Heading>
          <p className={`mt-2 text-sm leading-6 ${compact ? "text-muted-foreground" : "text-inverse-muted"}`}>{text}</p>
        </div>
        {sent ? (
          // Success morph: the form is replaced by a confirmation that draws its tick.
          <div role="status" className={`newsletter-success flex items-start gap-3 rounded-2xl p-4 ${compact ? "bg-gold-soft text-foreground" : "bg-inverse-foreground/10"}`}>
            <svg aria-hidden="true" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-gold-text mt-0.5 shrink-0">
              <circle cx="12" cy="12" r="10" />
              <path d="m8 12.5 3 3 5-6" className="tick" />
            </svg>
            <p className="text-sm leading-6">{successText}</p>
          </div>
        ) : (
          <form onSubmit={onSubmit} noValidate className={`flex flex-col gap-3 rounded-2xl ${compact ? "mt-3" : "bg-background text-foreground p-5 sm:p-6"}`}>
            {field("name", "Your name", "text", "name")}
            {field("email", "Your email", "email", "email")}
            {typoFix && !errors.email && (
              <p role="status" className="bg-gold-soft text-foreground flex flex-wrap items-center gap-x-2 rounded-lg px-3 py-2 text-sm">
                Did you mean <span className="font-medium">{typoFix}</span>?
                <button type="button" onClick={() => set("email", typoFix)} className="text-gold-text focus-visible:ring-ring/50 inline-flex min-h-11 items-center font-medium underline underline-offset-4 focus-visible:ring-[3px] focus-visible:outline-hidden">
                  Use this address
                </button>
              </p>
            )}
            <div className="flex flex-col gap-1.5">
              <div className="flex items-start gap-3">
                <input id={fid("consent")} type="checkbox" checked={values.consent} onChange={(e) => set("consent", e.target.checked)} className="accent-gold mt-1 size-5 shrink-0" {...invalid("consent")} />
                <label htmlFor={fid("consent")} className="text-sm leading-6">
                  I agree to receive Merrion Gold emails with offers and news, as described in the{" "}
                  <Link to="/privacy-policy/" className="text-gold-text underline underline-offset-4">privacy policy</Link>.
                </label>
              </div>
              {errors.consent && <p id={`${fid("consent")}-error`} className="text-destructive text-sm">{errors.consent}</p>}
            </div>
            <Button type="submit" className="h-11 w-full rounded-full sm:w-fit sm:px-8">Sign up</Button>
          </form>
        )}
      </div>
    </section>
  );
}
