import { describe, expect, it } from 'vitest';
import { canSeeKbVisibility, capabilitiesFor, homePathFor, SOP_SCOPE_BY_REGION, sopScopeFor, type SopScopeTable } from './branch-access';
import { BranchRegionEnum } from './branch.schema';

describe('capabilitiesFor', () => {
  it('gives Irish branches everything', () => {
    const caps = capabilitiesFor({ branchRegion: 'IE', admin: false });
    expect(caps).toEqual({ pricingWorkbook: true, assistant: true, sidebar: true, knowledge: 'everything' });
  });

  it('treats a user with no branch as Irish so existing accounts are unchanged', () => {
    expect(capabilitiesFor({ branchRegion: null, admin: false }).pricingWorkbook).toBe(true);
  });

  it('removes the Pricing Workbook and assistant from UK branches', () => {
    const caps = capabilitiesFor({ branchRegion: 'UK', admin: false });
    expect(caps.pricingWorkbook).toBe(false);
    expect(caps.assistant).toBe(false);
    expect(caps.sidebar).toBe(false);
    expect(caps.knowledge).toBe('shared');
  });

  it('never restricts an admin', () => {
    expect(capabilitiesFor({ branchRegion: 'UK', admin: true }).pricingWorkbook).toBe(true);
  });
});

describe('canSeeKbVisibility', () => {
  it('shows UK branches only SOPs classified for everyone', () => {
    const uk = capabilitiesFor({ branchRegion: 'UK', admin: false });
    expect(canSeeKbVisibility(uk, 'all')).toBe(true);
    expect(canSeeKbVisibility(uk, 'ie_only')).toBe(false);
  });

  it('shows Irish branches every SOP', () => {
    const ie = capabilitiesFor({ branchRegion: 'IE', admin: false });
    expect(canSeeKbVisibility(ie, 'ie_only')).toBe(true);
  });
});

describe('homePathFor', () => {
  it('sends UK branches to the Knowledge Center', () => {
    expect(homePathFor(capabilitiesFor({ branchRegion: 'UK', admin: false }))).toBe('/knowledge');
    expect(homePathFor(capabilitiesFor({ branchRegion: 'IE', admin: false }))).toBe('/dashboard');
  });
});

describe('Spain', () => {
  it('works like Ireland except for the assistant, which waits for Spanish procedures', () => {
    const es = capabilitiesFor({ branchRegion: 'ES', admin: false });
    expect(es).toEqual({ ...capabilitiesFor({ branchRegion: 'IE', admin: false }), assistant: false });
    expect(homePathFor(es)).toBe('/dashboard');
  });

  it('gives a Spanish admin the Irish set, assistant included', () => {
    expect(capabilitiesFor({ branchRegion: 'ES', admin: true }).assistant).toBe(true);
  });
});

describe('sopScopeFor', () => {
  it('gives Ireland, and a person with no branch, the Irish and all-jurisdiction SOPs', () => {
    for (const branchRegion of ['IE', null] as const) {
      expect(sopScopeFor({ branchRegion, admin: false })).toEqual({
        region: 'IE',
        jurisdictions: ['IE', 'all'],
        visibilities: ['all', 'ie_only'],
      });
    }
  });

  it('fails closed: a region with no table entry matches no document', () => {
    for (const branchRegion of ['UK', 'ES'] as const) {
      const scope = sopScopeFor({ branchRegion, admin: false });
      expect(scope.region).toBe(branchRegion);
      expect(scope.jurisdictions).toEqual([]);
      expect(scope.visibilities).toEqual([]);
    }
  });

  it('uses the entry a region is given, and nothing Irish leaks into it', () => {
    const table: SopScopeTable = { UK: { region: 'UK', jurisdictions: ['UK', 'all'], visibilities: ['all'] } };
    expect(sopScopeFor({ branchRegion: 'UK', admin: false }, table)).toEqual(table.UK);
  });

  it('scopes an admin like Ireland', () => {
    expect(sopScopeFor({ branchRegion: 'UK', admin: true }).region).toBe('IE');
  });

  it('invariant: a region with the assistant must have an SOP scope entry that never reaches Irish-only documents', () => {
    for (const region of BranchRegionEnum.options) {
      if (!capabilitiesFor({ branchRegion: region, admin: false }).assistant) continue;
      const entry = SOP_SCOPE_BY_REGION[region];
      expect(entry, `${region} has assistant: true but no SOP scope entry`).toBeDefined();
      expect(entry?.region).toBe(region);
      expect(entry?.jurisdictions.length).toBeGreaterThan(0);
      expect(entry?.visibilities.length).toBeGreaterThan(0);
      if (region !== 'IE') {
        expect(entry?.jurisdictions).not.toContain('IE');
        expect(entry?.visibilities).not.toContain('ie_only');
      }
    }
  });

  it('the invariant would catch an assistant region without an entry', () => {
    const assistantRegions = BranchRegionEnum.options.filter(
      (region) => capabilitiesFor({ branchRegion: region, admin: false }).assistant,
    );
    const withoutEntries: SopScopeTable = {};
    expect(assistantRegions.filter((region) => !withoutEntries[region])).toEqual(assistantRegions);
    expect(assistantRegions.length).toBeGreaterThan(0);
  });
});
