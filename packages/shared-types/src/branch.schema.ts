import { z } from 'zod';

export const CurrencyEnum = z.enum(['EUR', 'USD', 'GBP']);

/** Which side of the business a branch belongs to. Drives what its staff may use (see branch-access.ts). */
export const BranchRegionEnum = z.enum(['IE', 'UK', 'ES']);
export type BranchRegion = z.infer<typeof BranchRegionEnum>;

/** The branch as it travels on a session: just enough for the web app to work out capabilities. */
export const SessionBranchSchema = z.object({
  id: z.number(),
  name: z.string(),
  region: BranchRegionEnum,
});
export type SessionBranch = z.infer<typeof SessionBranchSchema>;

export const BranchSchema = z.object({
  id: z.number(),
  name: z.string(),
  region: BranchRegionEnum,
  address: z.string().nullable(),
  phone: z.string().nullable(),
  openingHours: z.string().nullable(),
  email: z.string().nullable(),
  whatsapp: z.string().nullable(),
  currency: CurrencyEnum,
  createdAt: z.iso.datetime(),
});

export const CreateBranchRequestSchema = z.object({
  name: z.string().max(200).min(1, 'Name is required'),
  address: z.string().max(500).optional(),
  phone: z.string().trim().max(40).optional(),
  openingHours: z.string().trim().max(500).optional(),
  email: z.string().trim().max(120).optional(),
  whatsapp: z.string().trim().max(40).optional(),
  region: BranchRegionEnum.default('IE'),
  currency: CurrencyEnum.default('EUR'),
});

/** Nullable text fields accept null or an empty string to clear the value. */
const clearableText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullable()
    .transform((v) => (v === '' ? null : v));

export const UpdateBranchRequestSchema = z.object({
  name: z.string().max(200).trim().min(1, 'Name is required').optional(),
  address: clearableText(500).optional(),
  phone: clearableText(40).optional(),
  openingHours: clearableText(500).optional(),
  email: clearableText(120).optional(),
  whatsapp: clearableText(40).optional(),
  region: BranchRegionEnum.optional(),
});

export type Branch = z.infer<typeof BranchSchema>;
export type CreateBranchRequest = z.infer<typeof CreateBranchRequestSchema>;
export type UpdateBranchRequest = z.infer<typeof UpdateBranchRequestSchema>;
