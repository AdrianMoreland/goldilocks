import { z } from "zod";

import { en } from "../i18n/en";

export const detailsSchema = z.object({
  name: z.string().trim().min(2, en.checkout.errors.name),
  email: z.string().trim().pipe(z.email(en.checkout.errors.email)),
  phone: z
    .string()
    .trim()
    .regex(/^\+?[\d\s()-]{7,20}$/, en.checkout.errors.phone),
  branch: z.enum(["dublin", "cork"], en.checkout.errors.branch),
  notes: z.string().trim().max(1000, en.checkout.errors.notes),
  terms: z.literal(true, en.checkout.errors.terms),
});

export type CheckoutDetails = z.input<typeof detailsSchema>;
export type ValidDetails = z.output<typeof detailsSchema>;
export type FieldErrors = Partial<Record<keyof CheckoutDetails, string>>;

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
  branch: z.enum(["dublin", "cork"]),
  lines: z.array(z.object({ name: z.string(), quantity: z.number(), unitPrice: z.number(), lineTotal: z.number() })),
  indicativeTotal: z.number(),
  /** The closing time warning was shown and accepted. */
  placedWhileClosed: z.boolean(),
});

export type OrderRequest = z.infer<typeof requestSchema>;

export const ORDER_REQUEST_KEY = "mg-order-request-v1";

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
