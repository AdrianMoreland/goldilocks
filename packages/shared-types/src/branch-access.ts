import type { BranchRegion } from './branch.schema';
import type { KbJurisdiction, KbVisibility } from './kb.schema';

/**
 * What a signed-in person may use, decided in ONE place from their branch. The API guard and the web app
 * both call this, so "UK branches don't get the Pricing Workbook" is a rule here, not a check scattered
 * across components. Add a capability by adding a field and a line per region below.
 */
export interface Capabilities {
  /** The /dashboard Pricing Workbook and every API behind it: prices, trade, portfolio, market mode, products. */
  pricingWorkbook: boolean;
  /**
   * Whether the branch may use the internal AI assistant at all. Ireland only for now (decision D-25): it answers from
   * the Irish procedures, so another region gets it once its own procedures are approved. What a person may do with it
   * (ask, draft replies) also depends on their permissions: see assistantAccess() in assistant-access.ts.
   */
  assistant: boolean;
  /** The side menu. A branch whose only page is the Knowledge Center has nowhere to navigate. */
  sidebar: boolean;
  /** Which SOPs the Knowledge Center lists: every one, or only those classified `all`. */
  knowledge: 'everything' | 'shared';
}

export interface CapabilitySubject {
  /** Null (no branch assigned) behaves as IE: every account that existed before branches keeps what it had. */
  branchRegion: BranchRegion | null;
  admin: boolean;
}

const BY_REGION: Record<BranchRegion, Capabilities> = {
  IE: { pricingWorkbook: true, assistant: true, sidebar: true, knowledge: 'everything' },
  UK: { pricingWorkbook: false, assistant: false, sidebar: false, knowledge: 'shared' },
  // Spain works like Ireland for pricing; narrow it here if Barcelona's pricing or VAT rules need to differ. No assistant
  // until Spanish procedures are approved: it would otherwise answer Spanish staff from Irish SOPs (decision D-25).
  ES: { pricingWorkbook: true, assistant: false, sidebar: true, knowledge: 'everything' },
};

export function capabilitiesFor(subject: CapabilitySubject): Capabilities {
  // Admins run the system and must be able to see (and classify) everything, wherever their desk is.
  if (subject.admin) return BY_REGION.IE;
  return BY_REGION[subject.branchRegion ?? 'IE'];
}

export function canSeeKbVisibility(capabilities: Capabilities, visibility: KbVisibility): boolean {
  return capabilities.knowledge === 'everything' || visibility === 'all';
}

/** Where a person lands after sign-in, and where a blocked page sends them. */
export function homePathFor(capabilities: Capabilities): string {
  return capabilities.pricingWorkbook ? '/dashboard' : '/knowledge';
}

/**
 * Which approved SOPs the assistant may be built from for one person (decisions D-25, D-30), as an explicit table: a region
 * only gets the assistant's SOPs once someone writes its entry here. Ireland gets the Irish and all-jurisdiction SOPs of
 * any visibility. UK and ES have no entry: they have no assistant yet, and a new entry must name only its own
 * jurisdiction plus `all` and `visibility: all`, so no region inherits an Irish-only document.
 */
export interface SopScope {
  region: BranchRegion;
  jurisdictions: KbJurisdiction[];
  visibilities: KbVisibility[];
}

export type SopScopeTable = Partial<Record<BranchRegion, SopScope>>;

export const SOP_SCOPE_BY_REGION: SopScopeTable = {
  IE: { region: 'IE', jurisdictions: ['IE', 'all'], visibilities: ['all', 'ie_only'] },
};

/**
 * The SOP scope for a person. Fails closed: a region with no table entry gets an empty scope, which matches no document.
 * Same region rule as capabilitiesFor: no branch counts as Ireland, and an admin works with the Irish set.
 */
export function sopScopeFor(subject: CapabilitySubject, table: SopScopeTable = SOP_SCOPE_BY_REGION): SopScope {
  const region: BranchRegion = subject.admin ? 'IE' : (subject.branchRegion ?? 'IE');
  return table[region] ?? { region, jurisdictions: [], visibilities: [] };
}
