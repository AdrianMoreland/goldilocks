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

/** The staff queue's states. Any state can be set from any other, so a mistake can be put right. */
export const ORDER_REQUEST_STATUSES = ['new', 'contacted', 'completed', 'cancelled'] as const;
export const OrderRequestStatusEnum = z.enum(ORDER_REQUEST_STATUSES);
export const ORDER_REQUEST_STATUS_LABELS: Record<(typeof ORDER_REQUEST_STATUSES)[number], string> = {
  new: 'New',
  contacted: 'Contacted',
  completed: 'Completed',
  cancelled: 'Cancelled',
};
export const ORDER_REQUEST_STAFF_NOTE_MAX = 2000;
/** The list holds the newest this many. */
export const ORDER_REQUEST_LIST_LIMIT = 500;

/** A stored request as staff see it. Money is what the server recorded when it arrived. */
export const StaffOrderRequestSchema = z.object({
  id: z.number().int(),
  reference: z.string(),
  name: z.string(),
  email: z.string(),
  phone: z.string(),
  branch: z.string(),
  /** The customer's own message. */
  notes: z.string(),
  paymentMethod: z.string(),
  lines: z.array(
    z.object({
      productId: z.number().int(),
      name: z.string(),
      quantity: z.number(),
      unitPrice: z.number(),
      lineTotal: z.number(),
    }),
  ),
  indicativeTotal: z.number(),
  spotAsOf: z.string(),
  pricesStale: z.boolean(),
  createdAt: z.string(),
  status: OrderRequestStatusEnum,
  staffNote: z.string(),
  updatedAt: z.string().nullable(),
  updatedBy: z.string().nullable(),
});

export const StaffOrderRequestListSchema = z.object({
  /** False while the website does not save requests, so none can arrive. */
  savingEnabled: z.boolean(),
  requests: z.array(StaffOrderRequestSchema),
});

export const UpdateOrderRequestSchema = z
  .object({
    status: OrderRequestStatusEnum.optional(),
    staffNote: z.string().trim().max(ORDER_REQUEST_STAFF_NOTE_MAX).optional(),
  })
  .refine((b) => b.status !== undefined || b.staffNote !== undefined, 'Nothing to change');

export type OrderRequestStatus = z.infer<typeof OrderRequestStatusEnum>;
export type StaffOrderRequest = z.infer<typeof StaffOrderRequestSchema>;
export type StaffOrderRequestList = z.infer<typeof StaffOrderRequestListSchema>;
export type UpdateOrderRequest = z.infer<typeof UpdateOrderRequestSchema>;
