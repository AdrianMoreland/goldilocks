import { z } from 'zod';
import type { AnalyticsKpi, AnalyticsPeriod, DayValue, HeatCell } from './analytics.schema';

/**
 * Staff activity: which pages people open, the actions they take, and how long they actively use the app.
 * Recorded for every signed-in person; shown to admins only (Admin Console, Activity tab).
 * Never holds what someone typed or customer details: `detail` is a short label the app builds.
 */

/** The app's areas, as the first part of the page path. */
export const ACTIVITY_AREAS = [
  'dashboard',
  'pricing',
  'orders',
  'customer-orders',
  'customers',
  'inventory',
  'stocktake',
  'invoices',
  'tradesheets',
  'import',
  'knowledge',
  'assistant',
  'news',
  'analytics',
  'rules',
  'project',
  'admin',
  'settings',
  'other',
] as const;
export type ActivityArea = (typeof ACTIVITY_AREAS)[number];

export const ACTIVITY_AREA_LABELS: Record<ActivityArea, string> = {
  dashboard: 'Pricing workbook',
  pricing: 'Pricing',
  orders: 'Orders',
  'customer-orders': 'Customer orders',
  customers: 'Customers',
  inventory: 'Inventory',
  stocktake: 'Stocktake',
  invoices: 'Invoices',
  tradesheets: 'Tradesheets',
  import: 'Import',
  knowledge: 'Knowledge',
  assistant: 'Assistant',
  news: 'Market news',
  analytics: 'Analytics',
  rules: 'Rules',
  project: 'Project',
  admin: 'Admin',
  settings: 'Settings',
  other: 'Other',
};

/** The area a page path belongs to ("/orders/12" → "orders"). */
export function activityAreaOf(path: string): ActivityArea {
  const first = (path.replace(/^[#/]+/, '').split(/[/?#]/)[0] ?? '').toLowerCase();
  return (ACTIVITY_AREAS as readonly string[]).includes(first) ? (first as ActivityArea) : 'other';
}

/** Action keys and their labels. Server actions are recorded by the API; client ones by the app. */
export const ACTIVITY_ACTION_LABELS: Record<string, string> = {
  'price.copy': 'Copied a price',
  'assistant.ask': 'Asked the assistant',
  'order.update': 'Updated an order',
  'handover.create': 'Wrote a handover',
  'customer-order.create': 'Logged a customer order',
  'customer-order.update': 'Updated a customer order',
  'product.update': 'Edited a product',
  'market-mode.set': 'Changed market mode',
  'import.run': 'Ran an import',
  'stocktake.update': 'Worked on a stocktake',
  'live-stock.paste': 'Pasted live stock',
  'live-stock.update': 'Updated live stock',
  'kb.edit': 'Edited an SOP',
  'export.csv': 'Exported a file',
};
export const activityActionLabel = (key: string) => ACTIVITY_ACTION_LABELS[key] ?? key;

export const ActivityEventSchema = z.object({
  kind: z.enum(['view', 'action']),
  area: z.enum(ACTIVITY_AREAS),
  action: z
    .string()
    .regex(/^[a-z][a-z.-]{1,40}$/)
    .optional(),
  detail: z.string().trim().max(120).optional(),
  /** When it happened in the browser; the server keeps it only if it is within the last 15 minutes. */
  at: z.string().max(64).datetime().optional(),
});
export type ActivityEvent = z.infer<typeof ActivityEventSchema>;

export const ActivityBatchSchema = z.object({
  events: z.array(ActivityEventSchema).max(50).default([]),
  /** Seconds of active use since the last batch (tab visible and touched); capped server-side. */
  activeSeconds: z.number().int().min(0).max(600).default(0),
});
export type ActivityBatch = z.infer<typeof ActivityBatchSchema>;

export interface ActivityPerson {
  id: string;
  name: string;
  role: string;
  branch: string | null;
  lastSeen: string | null;
  daysActive: number;
  sessions: number;
  activeMinutes: number;
  pageViews: number;
  actions: number;
  aiQuestions: number;
  topArea: string | null;
  /** Active minutes per day, the last 14 days (oldest first). */
  trend: number[];
}

export interface ActivityFeedItem {
  at: string;
  personId: string;
  name: string;
  area: string;
  action: string;
  detail: string | null;
}

export interface ActivityOverview {
  period: AnalyticsPeriod;
  kpis: AnalyticsKpi[];
  byDay: { day: string; people: number; sessions: number; ai: number }[];
  /** Active minutes per day; keys p0..p4 for the top five people, `others` for the rest. */
  minutesByPerson: Record<string, number | string>[];
  personKeys: { key: string; label: string }[];
  hours: HeatCell[];
  areas: { label: string; value: number }[];
  actions: { label: string; value: number }[];
  people: ActivityPerson[];
  feed: ActivityFeedItem[];
}

export interface ActivityPersonDetail {
  period: AnalyticsPeriod;
  person: ActivityPerson;
  kpis: AnalyticsKpi[];
  /** Active minutes per day, last 12 months. */
  year: DayValue[];
  hours: HeatCell[];
  areas: { label: string; value: number }[];
  actions: { label: string; value: number }[];
  feed: ActivityFeedItem[];
}
