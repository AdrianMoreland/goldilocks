import { useId, useState } from "react";
import { Link } from "react-router";
import { Button } from "@goldilocks/ui/button";
import { Input } from "@goldilocks/ui/input";

import { newsletterMailto, validateNewsletter, type NewsletterErrors, type NewsletterValues } from "../lib/mailto";

const EMPTY: NewsletterValues = { name: "", email: "", consent: false };

/** Newsletter sign-up. Until a mailing service exists it opens the visitor's email app with a sign-up request. */
export function NewsletterSignup() {
  const uid = useId();
  const [values, setValues] = useState(EMPTY);
  const [errors, setErrors] = useState<NewsletterErrors>({});
  const [sent, setSent] = useState(false);
  const id = (f: keyof NewsletterValues) => `${uid}-${f}`;
  const set = <K extends keyof NewsletterValues>(k: K, v: NewsletterValues[K]) => setValues((s) => ({ ...s, [k]: v }));
  const describedBy = (f: keyof NewsletterValues) => (errors[f] ? { "aria-invalid": true, "aria-describedby": `${id(f)}-error` } : {});

  const onSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const found = validateNewsletter(values);
    setErrors(found);
    const first = (Object.keys(found) as (keyof NewsletterValues)[])[0];
    if (first) {
      document.getElementById(id(first))?.focus();
      return;
    }
    window.location.href = newsletterMailto(values);
    setSent(true);
  };

  return (
    <section aria-labelledby={`${uid}-heading`} className="bg-card rounded-lg border p-6">
      <h2 id={`${uid}-heading`} className="text-2xl">
        Sign up to our newsletter
      </h2>
      <p className="text-muted-foreground mt-2 text-sm leading-6">Market updates and news from Merrion Gold by email.</p>
      {sent ? (
        <p role="status" className="mt-4 leading-7">
          Your email app should have opened with your sign-up request. Send it and we will add you to the list.
        </p>
      ) : (
        <form onSubmit={onSubmit} noValidate className="mt-4 grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <label htmlFor={id("name")} className="text-sm font-medium">Your name</label>
            <Input id={id("name")} name="name" autoComplete="name" value={values.name} onChange={(e) => set("name", e.target.value)} {...describedBy("name")} />
            {errors.name && <p id={`${id("name")}-error`} className="text-destructive text-sm">{errors.name}</p>}
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor={id("email")} className="text-sm font-medium">Your email</label>
            <Input id={id("email")} name="email" type="email" autoComplete="email" value={values.email} onChange={(e) => set("email", e.target.value)} {...describedBy("email")} />
            {errors.email && <p id={`${id("email")}-error`} className="text-destructive text-sm">{errors.email}</p>}
          </div>
          <div className="flex flex-col gap-1.5 sm:col-span-2">
            <div className="flex items-start gap-3">
              <input id={id("consent")} type="checkbox" checked={values.consent} onChange={(e) => set("consent", e.target.checked)} className="mt-1 size-4" {...describedBy("consent")} />
              <label htmlFor={id("consent")} className="text-sm leading-6">
                I agree to receive Merrion Gold emails with offers and news, as described in the{" "}
                <Link to="/privacy-policy/" className="text-gold-text underline underline-offset-4">privacy policy</Link>.
              </label>
            </div>
            {errors.consent && <p id={`${id("consent")}-error`} className="text-destructive text-sm">{errors.consent}</p>}
          </div>
          <div className="sm:col-span-2">
            <Button type="submit" variant="outline">Sign up</Button>
          </div>
        </form>
      )}
    </section>
  );
}
