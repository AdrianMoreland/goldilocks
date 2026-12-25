import { z } from 'zod';

/** A market event as a staff member writes it: a date, what happens, and an optional note. Entered by hand. */
export const MarketEventInputSchema = z.object({
  /** YYYY-MM-DD. */
  date: z.iso.date().refine((d) => d >= '2000-01-01' && d <= '2100-12-31', 'Pick a date between 2000 and 2100.'),
  title: z.string().trim().min(1, 'Give the event a title.').max(120),
  note: z.string().trim().max(500).default(''),
});
export type MarketEventInput = z.infer<typeof MarketEventInputSchema>;

export const MarketEventSchema = z.object({
  id: z.number().int(),
  date: z.iso.date(),
  title: z.string(),
  note: z.string(),
  createdBy: z.string(),
});
export type MarketEvent = z.infer<typeof MarketEventSchema>;
export const MarketEventListSchema = z.array(MarketEventSchema);
