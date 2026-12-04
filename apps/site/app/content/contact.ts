import { FACTS } from "../config/facts";
import type { PageContent } from "./types";

export interface ContactContent extends PageContent {
  formHeading: string;
  thanks: { heading: string; text: string; again: string };
  consent: string;
  branchPlaceholder: string;
}

// Rewritten from the merriongold.ie /contact/ page, /contact-thank-you/ and /enquiry-thank-you/ (2026-12-04).
// The form opens the visitor's email app (no backend yet), so the confirmation says so.
export const CONTACT: ContactContent = {
  path: "/contact/",
  seo: {
    title: "Contact Merrion Gold",
    description: "Call, WhatsApp or email Merrion Gold, or send a message. Head office on Burlington Road, Dublin 4, plus branches in Blanchardstown and Cork.",
  },
  h1: "Contact us",
  intro: "Call, message us on WhatsApp, or send a message from this page. The same number reaches every branch.",
  primaryAction: { label: "Send a message", to: "#message" },
  lastReviewed: "2026-12-04",
  formHeading: "Send a message",
  consent: "I agree that Merrion Gold may use these details to reply to my message.",
  branchPlaceholder: "No preference",
  thanks: {
    heading: "Your email is ready to send",
    text: `Your email app should now be open with your message filled in. Press send there to reach us. If nothing opened, email ${FACTS.email.value} or call ${FACTS.phone.value.display}.`,
    again: "Write another message",
  },
};
