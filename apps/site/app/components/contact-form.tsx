import { useId, useRef, useState } from "react";
import { Link } from "react-router";
import { Button } from "@goldilocks/ui/button";
import { Input } from "@goldilocks/ui/input";

import { FACTS } from "../config/facts";
import type { ContactContent } from "../content/contact";
import { buildMailto, EMPTY_ENQUIRY, validateEnquiry, type EnquiryErrors, type EnquiryField, type EnquiryValues } from "../lib/mailto";

const FIELD_CLASS = "border-input dark:bg-input/30 focus-visible:border-ring focus-visible:ring-ring/50 aria-invalid:border-destructive min-h-11 w-full rounded-md border bg-transparent px-3 py-2 text-base shadow-xs outline-none focus-visible:ring-[3px] md:text-sm";

function Field({ id, label, error, children }: { id: string; label: string; error?: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      {children}
      {error && (
        <p id={`${id}-error`} className="text-destructive text-sm">
          {error}
        </p>
      )}
    </div>
  );
}

/**
 * The enquiry form. There is no backend yet, so sending opens the visitor's email app with the message filled in
 * (lib/mailto.ts), then shows the thank-you in this page.
 */
export function ContactForm({ content }: { content: ContactContent }) {
  const uid = useId();
  const [values, setValues] = useState<EnquiryValues>(EMPTY_ENQUIRY);
  const [errors, setErrors] = useState<EnquiryErrors>({});
  const [sent, setSent] = useState(false);
  const thanksRef = useRef<HTMLDivElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const id = (name: EnquiryField) => `${uid}-${name}`;
  const set = <K extends EnquiryField>(name: K, value: EnquiryValues[K]) => {
    setValues((v) => ({ ...v, [name]: value }));
    setErrors((e) => ({ ...e, [name]: undefined }));
  };
  const invalid = (name: EnquiryField) => (errors[name] ? { "aria-invalid": true, "aria-describedby": `${id(name)}-error` } : {});

  function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    const found = validateEnquiry(values);
    setErrors(found);
    const first = (Object.keys(found) as EnquiryField[])[0];
    if (first) {
      formRef.current?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
      return;
    }
    window.location.href = buildMailto(values);
    setSent(true);
    requestAnimationFrame(() => thanksRef.current?.focus());
  }

  if (sent) {
    return (
      <div ref={thanksRef} tabIndex={-1} role="status" className="bg-card rounded-lg border p-6 outline-none">
        <h3 className="text-2xl">{content.thanks.heading}</h3>
        <p className="mt-3 leading-7">{content.thanks.text}</p>
        <div className="mt-5 flex flex-wrap gap-3">
          <Button
            variant="outline"
            onClick={() => {
              setValues(EMPTY_ENQUIRY);
              setSent(false);
            }}
          >
            {content.thanks.again}
          </Button>
          <Button asChild variant="outline">
            <Link to="/">Back to the home page</Link>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <form ref={formRef} onSubmit={onSubmit} noValidate className="bg-card flex flex-col gap-4 rounded-lg border p-5 sm:p-6">
      <Field id={id("name")} label="Name" error={errors.name}>
        <Input id={id("name")} name="name" autoComplete="name" value={values.name} onChange={(e) => set("name", e.target.value)} {...invalid("name")} />
      </Field>
      <Field id={id("email")} label="Email" error={errors.email}>
        <Input id={id("email")} name="email" type="email" autoComplete="email" value={values.email} onChange={(e) => set("email", e.target.value)} {...invalid("email")} />
      </Field>
      <Field id={id("branch")} label="Closest branch (optional)">
        <select id={id("branch")} name="branch" value={values.branch} onChange={(e) => set("branch", e.target.value)} className={FIELD_CLASS}>
          <option value="">{content.branchPlaceholder}</option>
          {FACTS.branches.value.map((b) => (
            <option key={b.slug} value={b.name}>
              {b.name}
            </option>
          ))}
        </select>
      </Field>
      <Field id={id("subject")} label="Subject" error={errors.subject}>
        <Input id={id("subject")} name="subject" value={values.subject} onChange={(e) => set("subject", e.target.value)} {...invalid("subject")} />
      </Field>
      <Field id={id("message")} label="Message" error={errors.message}>
        <textarea id={id("message")} name="message" rows={6} value={values.message} onChange={(e) => set("message", e.target.value)} className={FIELD_CLASS} {...invalid("message")} />
      </Field>
      <div>
        <div className="flex items-start gap-3">
          <input id={id("consent")} name="consent" type="checkbox" checked={values.consent} onChange={(e) => set("consent", e.target.checked)} className="accent-gold-text mt-1 size-5 shrink-0" {...invalid("consent")} />
          <label htmlFor={id("consent")} className="min-h-11 text-sm leading-6">
            {content.consent}{" "}
            <Link to="/privacy-policy/" className="text-gold-text font-medium underline underline-offset-4 tap">
              Privacy policy
            </Link>
          </label>
        </div>
        {errors.consent && (
          <p id={`${id("consent")}-error`} className="text-destructive mt-1.5 text-sm">
            {errors.consent}
          </p>
        )}
      </div>
      <Button type="submit" size="lg" className="self-start">
        Send a message
      </Button>
      <p className="text-muted-foreground text-xs">This opens your email app with the message ready to send.</p>
    </form>
  );
}
