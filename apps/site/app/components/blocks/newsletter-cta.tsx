import { useId, useRef, useState } from "react";
import { Link } from "react-router";
import { Button } from "@goldilocks/ui/button";

import { suggestEmailFix } from "../../lib/email-typo";
import { newsletterMailto, validateNewsletter, type NewsletterErrors, type NewsletterValues } from "../../lib/mailto";
import { AlertIcon, ArrowRight, Check } from "../icons";

const EMPTY: NewsletterValues = { name: "", email: "", consent: false };

export interface NewsletterCtaProps {
  eyebrow?: string;
  heading: string;
  text: string;
  /** Shown after sign-up. */
  successText: string;
  /** "panel" is the full card; "compact" is a small stacked form for the footer. */
  variant?: "panel" | "compact";
  /** The compact form sits under a footer heading, so it can be an h3. */
  headingLevel?: 2 | 3;
  id?: string;
}

/**
 * Newsletter call to action (devl newsletter-cta): a card with a dotted field fading in behind it, an eyebrow, a
 * headline, a one-row email input with its button, an inline "Did you mean ann@gmail.com?" catch for mistyped mail
 * domains, a shake on error, and a success state that the form blurs into. Name and consent sit under the email row
 * because the sign-up email asks for them. Validation and the email come from lib/mailto; until a mailing service
 * exists, signing up opens the visitor's email app. Motion is off for reduced motion.
 */
export function NewsletterCta({ eyebrow, heading, text, successText, variant = "panel", headingLevel = 2, id }: NewsletterCtaProps) {
  const uid = useId();
  const emailRef = useRef<HTMLInputElement>(null);
  const [values, setValues] = useState(EMPTY);
  const [errors, setErrors] = useState<NewsletterErrors>({});
  const [shake, setShake] = useState(0);
  const [sent, setSent] = useState(false);
  const fid = (f: keyof NewsletterValues) => `${uid}-${f}`;
  const set = <K extends keyof NewsletterValues>(k: K, v: NewsletterValues[K]) => {
    setValues((s) => ({ ...s, [k]: v }));
    if (errors[k]) setErrors((e) => ({ ...e, [k]: undefined }));
  };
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
      setShake((n) => n + 1);
      document.getElementById(fid(first))?.focus();
      return;
    }
    window.location.href = newsletterMailto(values);
    setSent(true);
  };

  const err = (f: keyof NewsletterValues) =>
    errors[f] && (
      <p id={`${fid(f)}-error`} role="alert" className="text-destructive flex items-center gap-1.5 text-xs">
        <AlertIcon size={14} className="shrink-0" />
        {errors[f]}
      </p>
    );

  const form = sent ? (
    // Success: the form is replaced by a confirmation that fades in and draws its tick.
    <div role="status" className="newsletter-success bg-gold-soft text-foreground flex items-start gap-3 rounded-2xl p-4">
      <span className="bg-primary text-primary-foreground mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full">
        <Check size={14} />
      </span>
      <p className="text-sm leading-6">{successText}</p>
    </div>
  ) : (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-3">
      <div key={shake} className={`flex flex-col gap-2 rounded-xl sm:flex-row sm:gap-0 sm:border sm:bg-background sm:p-1 sm:shadow-xs focus-within:sm:border-ring focus-within:sm:ring-[3px] focus-within:sm:ring-ring/25 ${shake ? "newsletter-shake" : ""} ${errors.email ? "sm:border-destructive/50" : "sm:border-input"}`}>
        <label htmlFor={fid("email")} className="sr-only">
          Your email
        </label>
        <input
          ref={emailRef}
          id={fid("email")}
          name="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          placeholder="you@example.com"
          value={values.email}
          onChange={(e) => set("email", e.target.value)}
          className="border-input bg-background placeholder:text-muted-foreground/70 focus-visible:border-ring focus-visible:ring-ring/25 h-11 w-full min-w-0 rounded-lg border px-3.5 text-base outline-none focus-visible:ring-[3px] sm:h-9 sm:flex-1 sm:border-0 sm:bg-transparent sm:px-2.5 sm:text-sm sm:focus-visible:ring-0"
          {...invalid("email")}
        />
        <Button type="submit" className="h-11 rounded-lg sm:h-9">
          Subscribe
          <ArrowRight />
        </Button>
      </div>
      {err("email")}
      {typoFix && !errors.email && (
        <p role="status" className="text-muted-foreground flex flex-wrap items-center gap-x-2 text-sm">
          Did you mean <span className="text-foreground font-medium">{typoFix}</span>?
          <button
            type="button"
            onClick={() => {
              set("email", typoFix);
              emailRef.current?.focus();
            }}
            className="text-gold-text focus-visible:ring-ring/50 inline-flex min-h-11 items-center font-medium underline underline-offset-4 focus-visible:ring-[3px] focus-visible:outline-hidden"
          >
            Use this address
          </button>
        </p>
      )}
      <div className="flex flex-col gap-1.5">
        <label htmlFor={fid("name")} className="text-sm font-medium">Your name</label>
        <input id={fid("name")} name="name" autoComplete="name" value={values.name} onChange={(e) => set("name", e.target.value)} className="border-input bg-background focus-visible:border-ring focus-visible:ring-ring/25 h-11 w-full rounded-lg border px-3.5 text-base outline-none focus-visible:ring-[3px] sm:h-9 sm:text-sm" {...invalid("name")} />
        {err("name")}
      </div>
      <div className="flex flex-col gap-1.5">
        <div className="flex items-start gap-3">
          <input id={fid("consent")} type="checkbox" checked={values.consent} onChange={(e) => set("consent", e.target.checked)} className="accent-gold mt-0.5 size-5 shrink-0" {...invalid("consent")} />
          <label htmlFor={fid("consent")} className="text-muted-foreground min-h-11 text-xs leading-5">
            I agree to receive Merrion Gold emails with offers and news, as described in the{" "}
            <Link to="/privacy-policy/" className="text-gold-text tap underline underline-offset-4">
              privacy policy
            </Link>
            .
          </label>
        </div>
        {err("consent")}
      </div>
    </form>
  );

  if (compact) {
    return (
      <section id={id} aria-labelledby={`${uid}-heading`}>
        <Heading id={`${uid}-heading`} className="text-sm font-semibold">{heading}</Heading>
        <p className="text-muted-foreground mt-1.5 mb-4 text-sm leading-6">{text}</p>
        {form}
      </section>
    );
  }
  return (
    <section id={id} aria-labelledby={`${uid}-heading`} className="bg-card border-hairline relative isolate mx-auto w-full max-w-[1312px] overflow-hidden rounded-3xl border shadow-xs">
      {/* A field of dots that fades toward the right. */}
      <div aria-hidden="true" className="absolute inset-0 -z-10 [background-size:16px_16px] [mask-image:radial-gradient(70%_80%_at_85%_50%,black,transparent)] bg-[radial-gradient(var(--hairline)_1px,transparent_1px)]" />
      <div className="grid items-center gap-8 px-5 py-10 sm:px-12 sm:py-14 md:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)] md:gap-12">
        <div>
          {eyebrow && <p className="text-muted-foreground text-xs font-medium tracking-widest uppercase">{eyebrow}</p>}
          <Heading id={`${uid}-heading`} className={`${eyebrow ? "mt-2" : ""} text-3xl leading-[1.1] text-balance sm:text-4xl`}>{heading}</Heading>
          <p className="text-muted-foreground mt-4 max-w-md text-sm leading-6 sm:text-base">{text}</p>
        </div>
        <div className="max-w-md">{form}</div>
      </div>
    </section>
  );
}
