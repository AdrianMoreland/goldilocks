import { z } from 'zod';

/**
 * Manual notes of what a competitor asked for a product on a day (F-10). Reference only: no price,
 * premium or buyback is ever calculated from them.
 */
export const CreateCompetitorNoteSchema = z.object({
  competitor: z.string().trim().min(1).max(80),
  product: z.string().trim().min(1).max(120),
  priceEur: z.number().positive().max(10_000_000).multipleOf(0.01),
  /** YYYY-MM-DD, the day the price was seen. Not in the future. */
  checkedOn: z.iso
    .date()
    // An hour's grace so that "today" in Dublin summer time is accepted just after midnight.
    .refine((d) => d <= new Date(Date.now() + 3_600_000).toISOString().slice(0, 10), 'The date cannot be in the future'),
});
export type CreateCompetitorNote = z.infer<typeof CreateCompetitorNoteSchema>;

export const CompetitorNoteSchema = z.object({
  id: z.number().int(),
  competitor: z.string(),
  product: z.string(),
  priceEur: z.number(),
  checkedOn: z.string(),
  /** Who noted it; null when that account has since been removed. */
  addedBy: z.string().nullable(),
  /** The person who added a note, and admins, may remove it. */
  canRemove: z.boolean(),
});
export type CompetitorNote = z.infer<typeof CompetitorNoteSchema>;

export const CompetitorNoteListSchema = z.array(CompetitorNoteSchema);
