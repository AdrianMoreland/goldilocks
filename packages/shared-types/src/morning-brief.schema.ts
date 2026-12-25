import { z } from 'zod';
import { MetalTypeEnum } from './spot-price.schema';
import { NewsItemSchema } from './news.schema';

/**
 * The morning brief (F-21): a read-only summary of what other pages already show. A part is null when the person may
 * not see that data on its own page. Built by rules only: no model, and it never asks the price vendor for anything.
 */
export const MorningSpotSchema = z.object({
  metalType: MetalTypeEnum,
  /** Latest stored price per troy ounce. */
  priceEur: z.number(),
  asOf: z.string(),
  /** The close the move is measured from; null when none is stored. */
  closeDate: z.string().nullable(),
  /** Null when there is no close, or the stored price is no newer than that close. */
  change: z.number().nullable(),
  changePercent: z.number().nullable(),
});
export type MorningSpot = z.infer<typeof MorningSpotSchema>;

export const MorningCollectionSchema = z.object({
  id: z.number(),
  reference: z.string(),
  client: z.string(),
  product: z.string(),
  qty: z.number().nullable(),
  branchCode: z.string().nullable(),
  checksDone: z.number(),
});
export type MorningCollection = z.infer<typeof MorningCollectionSchema>;

export const MorningSheetTaskSchema = z.object({
  id: z.number(),
  reference: z.string(),
  client: z.string(),
  sheet: z.string(),
  what: z.string(),
});

export const MorningTodoSchema = z.object({
  id: z.number(),
  text: z.string(),
  dueAt: z.string(),
  contactName: z.string().nullable(),
});

export const MorningBriefSchema = z.object({
  asOf: z.string(),
  spot: z.array(MorningSpotSchema).nullable(),
  news: z.array(NewsItemSchema).nullable(),
  /** Orders that can be handed over now. Orders carry no collection date, so none is claimed. */
  collections: z
    .object({ total: z.number(), coming: z.number(), rows: z.array(MorningCollectionSchema) })
    .nullable(),
  sheetTasks: z.object({ total: z.number(), rows: z.array(MorningSheetTaskSchema) }).nullable(),
  /** The person's own notebook to-dos that are due today or overdue. */
  todos: z.array(MorningTodoSchema).nullable(),
});
export type MorningBrief = z.infer<typeof MorningBriefSchema>;
