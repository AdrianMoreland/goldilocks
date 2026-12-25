import { z } from 'zod';
import type { OrderLifecycle, OrderQueue } from './orders';

/**
 * The collections board: which orders can be handed over, which are on the way, and the checks that make a bag ready.
 * Orders carry no collection date, so nothing here claims one. The checks follow the Customer collection procedure.
 */
export const COLLECTION_CHECKS = ['CONTENTS', 'BAGGED', 'INVOICE'] as const;
export type CollectionCheckItem = (typeof COLLECTION_CHECKS)[number];

export const COLLECTION_CHECK_LABELS: Record<CollectionCheckItem, string> = {
  CONTENTS: 'Contents checked against the invoice',
  BAGGED: 'Bag is in the customer safe',
  INVOICE: 'Paid and invoiced in BC',
};

export type CollectionStage = 'READY' | 'COMING';

/** READY: allocated or matched, so it can be handed over. COMING: paid but not there yet. Null: not a collection. */
export function collectionStage(order: { lifecycle: OrderLifecycle; queues: readonly OrderQueue[] }): CollectionStage | null {
  if (order.queues.includes('defer')) return null;
  switch (order.lifecycle) {
    case 'ALLOCATED':
    case 'MATCHED':
      return 'READY';
    case 'PAID':
    case 'ORDERED':
    case 'ARRIVED':
      return 'COMING';
    default:
      return null;
  }
}

export const CollectionCheckItemEnum = z.enum(COLLECTION_CHECKS);

export const CollectionCheckSchema = z.object({
  tradeId: z.number(),
  item: CollectionCheckItemEnum,
  by: z.string(),
  at: z.iso.datetime(),
});
export type CollectionCheck = z.infer<typeof CollectionCheckSchema>;
export const CollectionCheckListSchema = z.array(CollectionCheckSchema);

export const SetCollectionCheckRequestSchema = z.object({ item: CollectionCheckItemEnum, done: z.boolean() });
export type SetCollectionCheckRequest = z.infer<typeof SetCollectionCheckRequestSchema>;
