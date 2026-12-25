import { z } from 'zod';
import { SessionUserRoleEnum } from './session.schema';

/**
 * Named things a person may see or do, checked on the server for every request. A person's set is their role
 * preset, adjusted by their own overrides (grant or remove, optionally until a date). The admin flag holds every
 * permission. Add a page by adding its key here and to the presets it belongs to; the database stores keys as text,
 * so a removed key is simply ignored.
 */
export const PERMISSION_KEYS = [
  'analytics.market',
  'analytics.trade',
  'analytics.stock',
  'assistant.usage',
  // The assistant itself (decision D-24). Asking about procedures and drafting customer replies are separate on purpose:
  // drafting sends a customer's message to the model. Both also need the branch capability (assistantAccess()).
  'assistant.use',
  'assistant.draft',
  'admin.audit',
  // Whole pages. A role without the key neither sees the page in the menu nor gets its API calls answered.
  'page.dashboard',
  'page.inventory',
  'page.analytics',
  'page.knowledge',
  'page.stocktake',
  'page.customer-orders',
  // Website order requests, with the customer's contact details (F-32).
  'page.order-requests',
  'page.orders',
  'page.import',
  'page.customers',
  'page.invoices',
  'page.tradesheets',
  'page.rules',
  // The sales rules behind the Rules hub (F-53): saving a draft, and publishing or rolling back a version.
  'rules.edit',
  'rules.publish',
  'page.assistant',
  'page.news',
  // The morning brief (F-21). Each part of it also needs the permission of the page it comes from.
  'page.morning-brief',
  // Customer documents (F-57). Seeing the tab, making a document, and correcting an issued invoice are three separate
  // grants. The documents routes return only what a document needs, so these never open the customer or invoice lists.
  'page.documents',
  'documents.generate',
  'documents.correct-invoice',
  // The Notebook window (F-59). Each person sees only their own notes, whatever their role.
  'page.notebook',
  // Parts of a page, not whole pages. Off hides the feature in the UI and the server refuses its data.
  'feature.stock-levels',
] as const;

export const PermissionKeySchema = z.enum(PERMISSION_KEYS);
export type PermissionKey = z.infer<typeof PermissionKeySchema>;
export type PermissionRole = z.infer<typeof SessionUserRoleEnum>;

/** What each key means, for the roles matrix and the user sheet. */
export const PERMISSION_LABELS: Record<PermissionKey, { group: string; label: string }> = {
  'analytics.market': { group: 'Analytics', label: 'Market data' },
  'analytics.trade': { group: 'Analytics', label: 'Orders & finance' },
  'analytics.stock': { group: 'Analytics', label: 'Stock' },
  'assistant.usage': { group: 'Assistant', label: 'Assistant usage & cost' },
  'assistant.use': { group: 'Assistant', label: 'Ask the assistant (procedures)' },
  'assistant.draft': { group: 'Assistant', label: 'Draft customer replies (Email, WhatsApp)' },
  'admin.audit': { group: 'Admin', label: 'Audit log (read)' },
  'page.dashboard': { group: 'Pages', label: 'Pricing workbook' },
  'page.inventory': { group: 'Pages', label: 'Inventory' },
  'page.analytics': { group: 'Pages', label: 'Analytics' },
  'page.knowledge': { group: 'Pages', label: 'SOP library' },
  'page.stocktake': { group: 'Pages', label: 'Stocktake' },
  'page.customer-orders': { group: 'Pages', label: 'Customer orders' },
  'page.order-requests': { group: 'Pages', label: 'Order requests' },
  'page.orders': { group: 'Pages', label: 'Orders' },
  'page.import': { group: 'Pages', label: 'Import' },
  'page.customers': { group: 'Pages', label: 'Customers' },
  'page.invoices': { group: 'Pages', label: 'Invoices' },
  'page.tradesheets': { group: 'Pages', label: 'Trade sheets' },
  'page.rules': { group: 'Pages', label: 'Rules' },
  'rules.edit': { group: 'Rules', label: 'Edit sales rules (save a draft)' },
  'rules.publish': { group: 'Rules', label: 'Publish and roll back sales rules' },
  'page.assistant': { group: 'Pages', label: 'Assistant' },
  'page.news': { group: 'Pages', label: 'Market news' },
  'page.morning-brief': { group: 'Pages', label: 'Morning brief' },
  'page.documents': { group: 'Pages', label: 'Documents' },
  'documents.generate': { group: 'Documents', label: 'Generate customer documents (PDF)' },
  'documents.correct-invoice': { group: 'Documents', label: 'Correct an issued invoice (PDF copy)' },
  'page.notebook': { group: 'Pages', label: 'Notebook' },
  'feature.stock-levels': { group: 'Features', label: 'Stock levels in the pricing workbook' },
};

/**
 * Pages that can never be handed to anyone but an admin, so they are not in the matrix: the admin console can read
 * and edit the database, and the roadmap is the private plan. Both stay behind the admin flag on the server.
 */
export const ADMIN_ONLY_PAGES = ['Admin console', 'Project (roadmap)'] as const;

/** Pages every signed-in role has always had. */
const EVERYONE_PAGES: PermissionKey[] = ['page.dashboard', 'page.knowledge', 'page.news'];

/**
 * Every staff role may ask the assistant about procedures (they can already read the SOPs and live prices); drafting
 * customer replies is preset for the roles that answer customers. Others get drafting per person (decision D-24).
 */
const ASSISTANT_ASK: PermissionKey[] = ['assistant.use'];
const ASSISTANT_DRAFT: PermissionKey[] = ['assistant.use', 'assistant.draft'];

/** Managers and admins edit and publish the sales rules (owner decision 2026-11-19). */
const RULES_WRITE: PermissionKey[] = ['rules.edit', 'rules.publish'];

/** The starting presets, seeded once by the migration. Admins change them later in Roles & permissions. */
export const DEFAULT_ROLE_PERMISSIONS: Record<PermissionRole, readonly PermissionKey[]> = {
  ADMIN: PERMISSION_KEYS,
  // Everything built but not yet released (inventory, analytics market/trade/stock, assistant usage, orders, import,
  // customers, invoices, trade sheets, rules, stock levels) starts admin-only: an admin turns it on for a role in
  // Roles & permissions.
  MANAGER: [...EVERYONE_PAGES, ...ASSISTANT_DRAFT, ...RULES_WRITE, 'page.stocktake', 'page.customer-orders', 'page.order-requests'],
  SALES: [...EVERYONE_PAGES, ...ASSISTANT_DRAFT, 'page.order-requests'],
  ACCOUNTING: [...EVERYONE_PAGES, ...ASSISTANT_ASK],
  AUDITOR: ['admin.audit', ...EVERYONE_PAGES, ...ASSISTANT_ASK],
};

export interface RolePermissionRow {
  role: PermissionRole;
  key: string;
}

export interface PermissionOverrideRow {
  key: string;
  granted: boolean;
  /** Null means the override has no end date. */
  expiresAt: Date | null;
}

export interface PermissionSubject {
  role: PermissionRole;
  admin: boolean;
}

const KNOWN = new Set<string>(PERMISSION_KEYS);

/** A person's permissions, sorted. Expired overrides and keys no longer in the list are ignored. */
export function effectivePermissions(
  subject: PermissionSubject,
  presets: readonly RolePermissionRow[],
  overrides: readonly PermissionOverrideRow[],
  now: Date,
): PermissionKey[] {
  if (subject.admin) return [...PERMISSION_KEYS].sort();
  const held = new Set<string>(presets.filter((p) => p.role === subject.role).map((p) => p.key));
  for (const o of overrides) {
    if (o.expiresAt && o.expiresAt.getTime() <= now.getTime()) continue;
    if (o.granted) held.add(o.key);
    else held.delete(o.key);
  }
  return [...held].filter((k): k is PermissionKey => KNOWN.has(k)).sort();
}

/**
 * For reading responses only, never requests. The API releases before the web app, so an older build can be sent a key
 * it does not know yet: that key is dropped (it grants nothing) instead of failing the whole response.
 */
export const PermissionListResponseSchema = z
  .array(z.string())
  .transform((keys) => keys.filter((k): k is PermissionKey => KNOWN.has(k)));
