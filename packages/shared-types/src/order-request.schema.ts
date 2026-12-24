import { z } from 'zod';
import { PublicBranchEnum } from './public-catalog.schema';

/**
 * POST /public/order-requests: a website order request. The fields are what the shop's request page collects. It
 * carries no price: the server prices every line itself. Whether anything is kept is a server setting, off by default.
 */

export const ORDER_REQUEST_MAX_LINES = 50;
export const ORDER_REQUEST_MAX_QUANTITY = 99;
export const ORDER_REQUEST_NOTES_MAX = 1000;

export const OrderRequestPaymentMethodEnum = z.enum(['bank', 'card', 'cash']);

export const OrderRequestLineSchema = z.object({
  productId: z.number().int().positive().max(2147483647),
  quantity: z.number().int().min(1).max(ORDER_REQUEST_MAX_QUANTITY),
});

export const CreateOrderRequestSchema = z.object({
  /** The shop's `MG-YYMMDD-XXXX` reference, the one the customer is shown. */
  reference: z.string().regex(/^MG-\d{6}-[A-Z2-9]{4}$/),
  name: z.string().trim().min(2).max(200),
  email: z.string().trim().max(254).pipe(z.email()),
  phone: z
    .string()
    .trim()
    .regex(/^\+?[\d\s()-]{7,20}$/),
  branch: PublicBranchEnum,
  notes: z.string().trim().max(ORDER_REQUEST_NOTES_MAX).default(''),
  paymentMethod: OrderRequestPaymentMethodEnum.default('bank'),
  /** Both boxes must be ticked. */
  paymentAck: z.literal(true),
  terms: z.literal(true),
  lines: z
    .array(OrderRequestLineSchema)
    .min(1)
    .max(ORDER_REQUEST_MAX_LINES)
    .refine((lines) => new Set(lines.map((l) => l.productId)).size === lines.length, 'Each product may appear once'),
});

export const OrderRequestResponseSchema = z.object({
  /** False while saving is switched off: nothing was kept. */
  stored: z.boolean(),
  /** Null when nothing was stored. */
  reference: z.string().nullable(),
  /** The goods total as the server priced it, without any payment fee. Null when nothing was stored. */
  indicativeTotal: z.number().nullable(),
});

export type CreateOrderRequest = z.infer<typeof CreateOrderRequestSchema>;
export type OrderRequestResponse = z.infer<typeof OrderRequestResponseSchema>;
