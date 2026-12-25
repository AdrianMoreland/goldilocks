import { describe, expect, it } from 'vitest';
import { PermissionMatrixSchema, SetOverridesRequestSchema, UpdatePermissionMatrixRequestSchema } from './people.schema';
import {
  DEFAULT_ROLE_PERMISSIONS,
  PERMISSION_KEYS,
  PERMISSION_LABELS,
  PermissionListResponseSchema,
  effectivePermissions,
} from './permissions';

const NOW = new Date('2026-11-21T12:00:00Z');

describe('DEFAULT_ROLE_PERMISSIONS', () => {
  it('matches the agreed starting matrix', () => {
    const analytics = (role: keyof typeof DEFAULT_ROLE_PERMISSIONS) =>
      DEFAULT_ROLE_PERMISSIONS[role].filter((k) => k.startsWith('analytics.') || k === 'assistant.usage').sort();
    // The merged keys are admin-only for now; an admin hands them to a role in Roles & permissions.
    for (const role of ['SALES', 'ACCOUNTING', 'MANAGER', 'AUDITOR'] as const) expect(analytics(role)).toEqual([]);
    expect(analytics('ADMIN')).toEqual(['analytics.market', 'analytics.stock', 'analytics.trade', 'assistant.usage']);
    expect(DEFAULT_ROLE_PERMISSIONS.AUDITOR).toContain('admin.audit');
    expect([...DEFAULT_ROLE_PERMISSIONS.ADMIN].sort()).toEqual([...PERMISSION_KEYS].sort());
  });

  // Decision D-24 (2026-12-18): every role asks about procedures; drafting is preset for the roles that answer customers.
  it('presets the assistant keys per the agreed policy', () => {
    const assistant = (role: keyof typeof DEFAULT_ROLE_PERMISSIONS) =>
      DEFAULT_ROLE_PERMISSIONS[role].filter((k) => k === 'assistant.use' || k === 'assistant.draft').sort();
    for (const role of ['MANAGER', 'SALES'] as const) expect(assistant(role)).toEqual(['assistant.draft', 'assistant.use']);
    for (const role of ['ACCOUNTING', 'AUDITOR'] as const) expect(assistant(role)).toEqual(['assistant.use']);
  });
});

// F-57 (customer documents): new and unreleased, so admin-only until an admin hands it to a role.
describe('document keys', () => {
  const DOCUMENT_KEYS = ['page.documents', 'documents.generate', 'documents.correct-invoice'] as const;

  it('knows the three keys and labels each one', () => {
    for (const k of DOCUMENT_KEYS) expect(PERMISSION_KEYS).toContain(k);
    for (const k of DOCUMENT_KEYS) expect(PERMISSION_LABELS[k].label.length).toBeGreaterThan(0);
  });

  it('presets them to nobody but the admin role', () => {
    for (const role of ['MANAGER', 'SALES', 'ACCOUNTING', 'AUDITOR'] as const) {
      for (const k of DOCUMENT_KEYS) expect(DEFAULT_ROLE_PERMISSIONS[role]).not.toContain(k);
    }
    for (const k of DOCUMENT_KEYS) expect(DEFAULT_ROLE_PERMISSIONS.ADMIN).toContain(k);
  });
});

// F-59 (Notebook): new, so admin-only until an admin hands it to a role.
describe('notebook key', () => {
  it('is known, labelled and preset to nobody but the admin role', () => {
    expect(PERMISSION_KEYS).toContain('page.notebook');
    expect(PERMISSION_LABELS['page.notebook']).toEqual({ group: 'Pages', label: 'Notebook' });
    expect(DEFAULT_ROLE_PERMISSIONS.ADMIN).toContain('page.notebook');
    for (const role of ['MANAGER', 'SALES', 'ACCOUNTING', 'AUDITOR'] as const) {
      expect(DEFAULT_ROLE_PERMISSIONS[role]).not.toContain('page.notebook');
    }
  });
});

describe('page defaults', () => {
  const pages = (role: keyof typeof DEFAULT_ROLE_PERMISSIONS) =>
    DEFAULT_ROLE_PERMISSIONS[role].filter((k) => k.startsWith('page.')).sort();

  it('keeps unreleased pages admin-only', () => {
    for (const role of ['MANAGER', 'SALES', 'ACCOUNTING', 'AUDITOR'] as const) {
      for (const k of ['page.orders', 'page.import', 'page.customers', 'page.invoices', 'page.tradesheets', 'page.rules', 'page.assistant', 'page.inventory', 'page.analytics', 'feature.stock-levels'] as const) {
        expect(DEFAULT_ROLE_PERMISSIONS[role]).not.toContain(k);
      }
    }
  });

  it('keeps what managers and everyone already had', () => {
    expect(pages('MANAGER')).toEqual(['page.customer-orders', 'page.dashboard', 'page.knowledge', 'page.news', 'page.order-requests', 'page.stocktake']);
    expect(pages('SALES')).toEqual(['page.dashboard', 'page.knowledge', 'page.news', 'page.order-requests']);
  });
});

describe('effectivePermissions', () => {
  const presets = [
    { role: 'SALES' as const, key: 'analytics.market' as const },
    { role: 'SALES' as const, key: 'analytics.trade' as const },
    { role: 'MANAGER' as const, key: 'analytics.trade' as const },
  ];

  it('gives a person the permissions of their role preset only', () => {
    expect(effectivePermissions({ role: 'SALES', admin: false }, presets, [], NOW)).toEqual([
      'analytics.market',
      'analytics.trade',
    ]);
  });

  it('adds a grant override and removes a removal override', () => {
    const overrides = [
      { key: 'assistant.usage' as const, granted: true, expiresAt: null },
      { key: 'analytics.trade' as const, granted: false, expiresAt: null },
    ];
    expect(effectivePermissions({ role: 'SALES', admin: false }, presets, overrides, NOW)).toEqual([
      'analytics.market',
      'assistant.usage',
    ]);
  });

  it('ignores an override whose end date has passed', () => {
    const overrides = [
      { key: 'assistant.usage' as const, granted: true, expiresAt: new Date('2026-11-20T00:00:00Z') },
      { key: 'analytics.trade' as const, granted: false, expiresAt: new Date('2026-11-21T11:59:59Z') },
    ];
    expect(effectivePermissions({ role: 'SALES', admin: false }, presets, overrides, NOW)).toEqual([
      'analytics.market',
      'analytics.trade',
    ]);
  });

  it('keeps an override that ends later', () => {
    const overrides = [{ key: 'analytics.stock' as const, granted: true, expiresAt: new Date('2026-12-12T00:00:00Z') }];
    expect(effectivePermissions({ role: 'SALES', admin: false }, presets, overrides, NOW)).toContain('analytics.stock');
  });

  it('gives the admin flag every permission, whatever the role and overrides say', () => {
    const overrides = [{ key: 'analytics.market' as const, granted: false, expiresAt: null }];
    expect(effectivePermissions({ role: 'SALES', admin: true }, presets, overrides, NOW)).toEqual(
      [...PERMISSION_KEYS].sort(),
    );
  });

  it('drops keys that are no longer in the permission list', () => {
    const stale = [...presets, { role: 'SALES' as const, key: 'analytics.removed' as never }];
    expect(effectivePermissions({ role: 'SALES', admin: false }, stale, [], NOW)).toEqual([
      'analytics.market',
      'analytics.trade',
    ]);
  });
});

describe('analytics key merge', () => {
  // What each role held before the merge, mapped the way the migration rewrites rows.
  const OLD_ANALYTICS = {
    ADMIN: ['pricing', 'sales', 'orders', 'inventory', 'customers', 'chatbot', 'ops'],
    MANAGER: ['pricing', 'sales', 'orders', 'inventory', 'customers'],
    SALES: ['pricing', 'orders', 'inventory'],
    ACCOUNTING: ['sales', 'customers'],
    AUDITOR: ['pricing', 'sales', 'orders', 'inventory', 'customers', 'chatbot', 'ops'],
  } as const;
  const MAP: Record<string, string | null> = {
    pricing: 'analytics.market',
    sales: 'analytics.trade',
    orders: 'analytics.trade',
    customers: 'analytics.trade',
    inventory: 'analytics.stock',
    chatbot: 'assistant.usage',
    ops: null,
  };
  const MERGED = (k: string) => k.startsWith('analytics.') || k === 'assistant.usage';

  it('gives ADMIN the new keys for its old ones', () => {
    const expected = [...new Set(OLD_ANALYTICS.ADMIN.map((k) => MAP[k]).filter((k): k is string => k !== null))].sort();
    expect(DEFAULT_ROLE_PERMISSIONS.ADMIN.filter(MERGED).sort()).toEqual(expected);
  });

  // Owner's decision: the four merged keys are admin-only until an admin hands them to a role.
  it.each(['MANAGER', 'SALES', 'ACCOUNTING', 'AUDITOR'] as const)('gives %s none of the merged keys', (role) => {
    expect(DEFAULT_ROLE_PERMISSIONS[role].filter(MERGED)).toEqual([]);
  });
});

describe('permission keys this build does not know', () => {
  const sent = ['page.orders', 'page.not-yet-known'];

  it('are dropped from responses, keeping the known ones', () => {
    expect(PermissionListResponseSchema.parse(sent)).toEqual(['page.orders']);
    const matrix = PermissionMatrixSchema.parse({ ADMIN: sent, MANAGER: sent, SALES: [], ACCOUNTING: [], AUDITOR: [] });
    expect(matrix.MANAGER).toEqual(['page.orders']);
  });

  it('do not excuse a malformed response', () => {
    for (const bad of ['page.orders', { keys: sent }, null, undefined, [1]]) {
      expect(PermissionListResponseSchema.safeParse(bad).success).toBe(false);
    }
  });

  it('are still refused in writes', () => {
    const key = 'page.not-yet-known';
    const overrides = [{ key, granted: true, expiresAt: null }];
    expect(SetOverridesRequestSchema.safeParse({ overrides, reason: 'why' }).success).toBe(false);
    const changes = [{ role: 'SALES', key, granted: true }];
    expect(UpdatePermissionMatrixRequestSchema.safeParse({ changes, reason: 'why' }).success).toBe(false);
  });
});
