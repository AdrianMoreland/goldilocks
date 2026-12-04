// The contact form has no backend yet: sending opens the visitor's email client with the message filled in.
import { FACTS } from "../config/facts";

export interface EnquiryValues {
  name: string;
  email: string;
  /** A branch name, or "" for no preference. */
  branch: string;
  subject: string;
  message: string;
  consent: boolean;
}

export type EnquiryField = keyof EnquiryValues;
export type EnquiryErrors = Partial<Record<EnquiryField, string>>;

export const EMPTY_ENQUIRY: EnquiryValues = { name: "", email: "", branch: "", subject: "", message: "", consent: false };

const EMAIL_SHAPE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** What is missing or wrong, by field. An empty object means the form can be sent. */
export function validateEnquiry(v: EnquiryValues): EnquiryErrors {
  const errors: EnquiryErrors = {};
  if (!v.name.trim()) errors.name = "Enter your name.";
  if (!v.email.trim()) errors.email = "Enter your email address.";
  else if (!EMAIL_SHAPE.test(v.email.trim())) errors.email = "Enter a valid email address.";
  if (!v.subject.trim()) errors.subject = "Enter a subject.";
  if (!v.message.trim()) errors.message = "Write your message.";
  if (!v.consent) errors.consent = "Please tick the box to continue.";
  return errors;
}

/** The text of the email body: the message, then who it is from. Lines are joined with CRLF as mail clients expect. */
export function enquiryBody(v: EnquiryValues): string {
  const lines = [v.message.trim(), "", `Name: ${v.name.trim()}`, `Email: ${v.email.trim()}`];
  if (v.branch) lines.push(`Preferred branch: ${v.branch}`);
  return lines.join("\r\n");
}

/** A mailto: link to the company address with the subject and body filled in. */
export function buildMailto(v: EnquiryValues, to: string = FACTS.email.value): string {
  const params = [`subject=${encodeURIComponent(v.subject.trim())}`, `body=${encodeURIComponent(enquiryBody(v))}`];
  return `mailto:${to}?${params.join("&")}`;
}

export interface NewsletterValues {
  name: string;
  email: string;
  consent: boolean;
}

export type NewsletterErrors = Partial<Record<keyof NewsletterValues, string>>;

/** What is missing or wrong in a newsletter sign-up, by field. */
export function validateNewsletter(v: NewsletterValues): NewsletterErrors {
  const errors: NewsletterErrors = {};
  if (!v.name.trim()) errors.name = "Enter your name.";
  if (!v.email.trim()) errors.email = "Enter your email address.";
  else if (!EMAIL_SHAPE.test(v.email.trim())) errors.email = "Enter a valid email address.";
  if (!v.consent) errors.consent = "Please tick the box to sign up.";
  return errors;
}

/** The newsletter has no mailing service yet: signing up opens an email to the company asking to be added. */
export function newsletterMailto(v: NewsletterValues, to: string = FACTS.email.value): string {
  const body = ["Please add me to the Merrion Gold newsletter.", "", `Name: ${v.name.trim()}`, `Email: ${v.email.trim()}`].join("\r\n");
  return `mailto:${to}?subject=${encodeURIComponent("Newsletter sign-up")}&body=${encodeURIComponent(body)}`;
}
