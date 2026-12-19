import { describe, expect, it } from 'vitest';
import type { AiMode } from './ai.schema';
import { assistantAccess, canUseAssistantMode, isDraftMode } from './assistant-access';
import type { BranchRegion } from './branch.schema';
import { capabilitiesFor } from './branch-access';
import {
  DEFAULT_ROLE_PERMISSIONS,
  effectivePermissions,
  type PermissionOverrideRow,
  type PermissionRole,
  type RolePermissionRow,
} from './permissions';

const NOW = new Date('2026-12-18T12:00:00Z');
const ROLES: PermissionRole[] = ['ADMIN', 'MANAGER', 'SALES', 'ACCOUNTING', 'AUDITOR'];
const REGIONS: (BranchRegion | null)[] = ['IE', 'UK', 'ES', null];
const MODES: AiMode[] = ['procedures', 'email', 'whatsapp'];

/** The presets as the migration seeds them. */
const PRESETS: RolePermissionRow[] = ROLES.flatMap((role) => DEFAULT_ROLE_PERMISSIONS[role].map((key) => ({ role, key })));

function accessOf(
  role: PermissionRole,
  region: BranchRegion | null,
  { admin = false, overrides = [] as PermissionOverrideRow[] } = {},
) {
  const held = effectivePermissions({ role, admin }, PRESETS, overrides, NOW);
  return assistantAccess(capabilitiesFor({ branchRegion: region, admin }), (key) => held.includes(key));
}

/** The agreed matrix (D-24, D-25): which modes each role gets in an Irish (or branchless) desk. */
const IRISH_MODES: Record<PermissionRole, AiMode[]> = {
  ADMIN: ['procedures', 'email', 'whatsapp'],
  MANAGER: ['procedures', 'email', 'whatsapp'],
  SALES: ['procedures', 'email', 'whatsapp'],
  ACCOUNTING: ['procedures'],
  AUDITOR: ['procedures'],
};

describe('assistantAccess: role x region x mode matrix', () => {
  for (const role of ROLES) {
    for (const region of REGIONS) {
      for (const mode of MODES) {
        const irish = region === 'IE' || region === null;
        const allowed = irish && IRISH_MODES[role].includes(mode);
        it(`${role} in ${region ?? 'no branch'} ${allowed ? 'may' : 'may not'} use ${mode}`, () => {
          expect(canUseAssistantMode(accessOf(role, region), mode)).toBe(allowed);
        });
      }
    }
  }
});

describe('assistantAccess: admins', () => {
  it('gives an admin every mode wherever their desk is (admins count as Ireland)', () => {
    for (const region of REGIONS) {
      expect(accessOf('SALES', region, { admin: true }).modes).toEqual(MODES);
    }
  });
});

describe('assistantAccess: per-person overrides', () => {
  it('lets an admin grant drafting to one Accounting user', () => {
    const access = accessOf('ACCOUNTING', 'IE', { overrides: [{ key: 'assistant.draft', granted: true, expiresAt: null }] });
    expect(access).toEqual({ ask: true, draft: true, modes: MODES });
  });

  it('ignores an expired drafting grant', () => {
    const expired = new Date('2026-12-01T00:00:00Z');
    const access = accessOf('AUDITOR', 'IE', { overrides: [{ key: 'assistant.draft', granted: true, expiresAt: expired }] });
    expect(access.modes).toEqual(['procedures']);
  });

  it('lets an admin remove drafting from one Sales user', () => {
    const access = accessOf('SALES', 'IE', { overrides: [{ key: 'assistant.draft', granted: false, expiresAt: null }] });
    expect(access.modes).toEqual(['procedures']);
  });

  it('never allows drafting without assistant.use', () => {
    const access = accessOf('SALES', 'IE', { overrides: [{ key: 'assistant.use', granted: false, expiresAt: null }] });
    expect(access).toEqual({ ask: false, draft: false, modes: [] });
  });

  it('does not let a grant outrank the branch: a UK user with both keys still gets nothing', () => {
    const access = accessOf('SALES', 'UK', {
      overrides: [
        { key: 'assistant.use', granted: true, expiresAt: null },
        { key: 'assistant.draft', granted: true, expiresAt: null },
      ],
    });
    expect(access.modes).toEqual([]);
  });
});

describe('isDraftMode', () => {
  it('marks Email and WhatsApp as drafting', () => {
    expect(MODES.filter(isDraftMode)).toEqual(['email', 'whatsapp']);
  });
});
