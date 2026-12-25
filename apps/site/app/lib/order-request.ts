import { OrderRequestResponseSchema, type CreateOrderRequest } from "@goldilocks/shared-types";
import { z } from "zod";

import { BRANCH_CODES } from "../config/company";
import { en } from "../i18n/en";
import { API_URL } from "./catalog";

const branchSchema = z.enum(BRANCH_CODES, en.checkout.errors.branch);

/** How the customer means to pay, once the quote is confirmed. Bank transfer is the recommended default. */
export const PAYMENT_METHODS = ["bank", "card", "cash"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const detailsSchema = z.object({
  name: z.string().trim().min(2, en.checkout.errors.name),
  email: z.string().trim().pipe(z.email(en.checkout.errors.email)),
  phone: z
    .string()
    .trim()
    .regex(/^\+?[\d\s()-]{7,20}$/, en.checkout.errors.phone),
  branch: branchSchema,
  notes: z.string().trim().max(1000, en.checkout.errors.notes).default(""),
  paymentMethod: z.enum(PAYMENT_METHODS).default("bank"),
  /** Step 3: prices are not locked until funds are received. */
  paymentAck: z.literal(true, en.checkout.errors.paymentAck),
  terms: z.literal(true, en.checkout.errors.terms),
});

/** The fields each folding step of the request page checks before it closes. */
export const STEP_FIELDS = {
  details: ["name", "email", "phone"],
  collection: ["branch", "notes"],
  payment: ["paymentMethod", "paymentAck"],
  review: ["terms"],
} as const satisfies Record<string, readonly (keyof z.input<typeof detailsSchema>)[]>;
export type CheckoutStep = keyof typeof STEP_FIELDS;

export type CheckoutDetails = z.input<typeof detailsSchema>;
export type ValidDetails = z.output<typeof detailsSchema>;
export type FieldErrors = Partial<Record<keyof CheckoutDetails, string>>;

/** The errors of one step only. */
export function stepErrors(details: Partial<CheckoutDetails>, step: CheckoutStep): FieldErrors {
  const result = validateDetails(details);
  if (result.ok) return {};
  const fields: readonly (keyof CheckoutDetails)[] = STEP_FIELDS[step];
  return Object.fromEntries(Object.entries(result.errors).filter(([key]) => fields.includes(key as keyof CheckoutDetails))) as FieldErrors;
}

export function validateDetails(details: Partial<CheckoutDetails>): { ok: true; data: ValidDetails } | { ok: false; errors: FieldErrors } {
  const result = detailsSchema.safeParse(details);
  if (result.success) return { ok: true, data: result.data };
  const errors: FieldErrors = {};
  for (const issue of result.error.issues) {
    const key = issue.path[0] as keyof CheckoutDetails;
    errors[key] ??= issue.message;
  }
  return { ok: false, errors };
}

const requestSchema = z.object({
  reference: z.string(),
  createdAt: z.string(),
  /** When the indicative prices were read. */
  spotAsOf: z.string(),
  customer: z.object({ name: z.string(), email: z.string(), phone: z.string(), notes: z.string() }),
  branch: z.enum(BRANCH_CODES),
  paymentMethod: z.enum(PAYMENT_METHODS).default("bank"),
  /** Estimated date everything can be collected, or null when it depends on the supplier. */
  readyBy: z.string().nullable(),
  lines: z.array(z.object({ name: z.string(), quantity: z.number(), unitPrice: z.number(), lineTotal: z.number() })),
  indicativeTotal: z.number(),
  /** The closing time warning was shown and accepted. */
  placedWhileClosed: z.boolean(),
});

export type OrderRequest = z.infer<typeof requestSchema>;

/**
 * "stored" only when the server answered that it kept the request. "not-sent": it answered that it did not. "unconfirmed":
 * no usable answer, or the reference is already on record (409, a repeat after a lost answer), so it may be with us.
 */
export type SendOutcome = "stored" | "not-sent" | "unconfirmed";

const SEND_TIMEOUT_MS = 20_000;

/** POST /public/order-requests. Never throws. */
export async function sendOrderRequest(body: CreateOrderRequest, fetcher: typeof fetch = fetch, apiUrl: string = API_URL): Promise<SendOutcome> {
  // Without an API (local preview, the recorded sample) there is nowhere to send it.
  if (!apiUrl) return "not-sent";
  try {
    const res = await fetcher(`${apiUrl}/public/order-requests`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
    });
    if (res.ok) return OrderRequestResponseSchema.parse(await res.json()).stored ? "stored" : "not-sent";
    // A 4xx is a refusal, except 409: that reference is already kept.
    return res.status >= 400 && res.status < 500 && res.status !== 409 ? "not-sent" : "unconfirmed";
  } catch {
    return "unconfirmed";
  }
}

// v3: only requests the server stored are kept here. Earlier entries were never sent, so they must not read as sent.
export const ORDER_REQUEST_KEY = "mg-order-request-v3";

// Reading window.sessionStorage itself throws when storage is blocked, so it is only touched inside the try blocks below.
const session = () => window.sessionStorage;

/** Returns false when the request could not be stored (storage blocked or full). Never throws. */
export function saveOrderRequest(request: OrderRequest, storage?: Pick<Storage, "setItem">): boolean {
  try {
    (storage ?? session()).setItem(ORDER_REQUEST_KEY, JSON.stringify(request));
    return true;
  } catch {
    return false;
  }
}

export function loadOrderRequest(storage?: Pick<Storage, "getItem">): OrderRequest | null {
  try {
    const raw = (storage ?? session()).getItem(ORDER_REQUEST_KEY);
    if (!raw) return null;
    const parsed = requestSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}
