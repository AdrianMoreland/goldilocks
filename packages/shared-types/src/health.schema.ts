import { z } from 'zod';
import { FetchAttemptSchema, FetchTriggerEnum } from './fetch-attempt.schema';
import { MetalTypeEnum } from './spot-price.schema';

// Admin health data (O-03). Every route returning these is admin-only, and none carries a secret value
// or a raw error from a dependency.

export const HealthDependencyEnum = z.enum(['postgres', 'redis', 'metalsVendor']);

/** `unknown` = nothing to judge from (the price vendor is never called just to check it). */
export const HealthCheckStatusEnum = z.enum(['up', 'degraded', 'down', 'unknown']);

export const HealthCheckResultSchema = z.object({
  dependency: HealthDependencyEnum,
  status: HealthCheckStatusEnum,
  latencyMs: z.number().int().nullable(),
  detail: z.string(),
});

export const HealthCheckRecordSchema = HealthCheckResultSchema.extend({
  id: z.string(),
  checkedAt: z.iso.datetime(),
});

export const PriceQuotaSchema = z.object({
  periodStart: z.iso.datetime(),
  /** Live-price calls recorded this calendar month (UTC). Historic backfills are not recorded. */
  used: z.number().int(),
  /** The plan's monthly allowance, or null when it has not been configured. */
  limit: z.number().int().nullable(),
});

/** The newest stored price of one metal. Read from the database only. */
export const MetalFeedSchema = z.object({
  metal: MetalTypeEnum,
  /** When the vendor struck the price; null when none is stored. */
  priceAt: z.iso.datetime().nullable(),
  /** When we stored it. */
  receivedAt: z.iso.datetime().nullable(),
  source: z.string().nullable(),
  /** Vendor calls in the last 24 hours that brought no usable rate for this metal. */
  failures24h: z.number().int(),
});

export const HealthSnapshotSchema = z.object({
  checkedAt: z.iso.datetime(),
  commitSha: z.string().nullable(),
  startedAt: z.iso.datetime(),
  uptimeSeconds: z.number().int(),
  priceCronRunning: z.boolean(),
  vendorLastAttemptAt: z.iso.datetime().nullable(),
  vendorLastSuccessAt: z.iso.datetime().nullable(),
  dependencies: z.array(HealthCheckResultSchema),
  /** Null when the database can't be read. */
  priceQuota: PriceQuotaSchema.nullable(),
  /** Null when the database can't be read. */
  metals: z.array(MetalFeedSchema).nullable(),
});

const dateRange = {
  from: z.iso.datetime().optional(),
  to: z.iso.datetime().optional(),
};
const exportLimit = z.coerce.number().int().min(1).max(5000).default(200);

export const HealthHistoryQuerySchema = z.object({
  dependency: HealthDependencyEnum.optional(),
  status: HealthCheckStatusEnum.optional(),
  ...dateRange,
  limit: exportLimit,
});

export const HealthFetchHistoryQuerySchema = z.object({
  success: z.enum(['true', 'false']).optional(),
  triggeredBy: FetchTriggerEnum.optional(),
  ...dateRange,
  limit: exportLimit,
});

export const SettingEntrySchema = z.object({
  name: z.string(),
  secret: z.boolean(),
  set: z.boolean(),
  /** Always null for a secret. */
  value: z.string().nullable(),
});

export const HealthDiagnosticsSchema = z.object({
  snapshot: HealthSnapshotSchema,
  settings: z.array(SettingEntrySchema),
  /** Null when the database can't be read, so the file still downloads during an outage. */
  healthHistory: z.array(HealthCheckRecordSchema).nullable(),
  fetchHistory: z.array(FetchAttemptSchema).nullable(),
});

export type HealthDependency = z.infer<typeof HealthDependencyEnum>;
export type HealthCheckStatus = z.infer<typeof HealthCheckStatusEnum>;
export type HealthCheckResult = z.infer<typeof HealthCheckResultSchema>;
export type HealthCheckRecord = z.infer<typeof HealthCheckRecordSchema>;
export type MetalFeed = z.infer<typeof MetalFeedSchema>;
export type PriceQuota = z.infer<typeof PriceQuotaSchema>;
export type HealthSnapshot = z.infer<typeof HealthSnapshotSchema>;
export type HealthHistoryQuery = z.infer<typeof HealthHistoryQuerySchema>;
export type HealthFetchHistoryQuery = z.infer<typeof HealthFetchHistoryQuerySchema>;
export type SettingEntry = z.infer<typeof SettingEntrySchema>;
export type HealthDiagnostics = z.infer<typeof HealthDiagnosticsSchema>;
