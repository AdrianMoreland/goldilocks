import { type KbDocument, type SopScopeTable } from '@goldilocks/shared-types';
import type { KnowledgeService } from '../knowledge/knowledge.service';
import { FullCorpusContext } from './sop-context.provider';

const doc = (
    slug: string,
    overrides: Partial<KbDocument> = {},
): KbDocument => ({
    slug,
    title: slug,
    category: 'sales',
    jurisdiction: 'IE',
    owner: 'Adrian',
    status: 'approved',
    visibility: 'ie_only',
    version: 1,
    contentUpdatedOn: '2026-09-30',
    updatedAt: '2026-09-30T00:00:00.000Z',
    markdown: `## Purpose\n${slug} text`,
    ...overrides,
});

const CORPUS: KbDocument[] = [
    doc('ie-only'),
    doc('shared', { jurisdiction: 'all', visibility: 'all' }),
    doc('uk-sop', { jurisdiction: 'UK', visibility: 'all' }),
    doc('es-sop', { jurisdiction: 'ES', visibility: 'all' }),
    doc('readme', { category: 'meta', jurisdiction: 'all', visibility: 'all' }),
];

/** A stand-in for the database filter, so the test covers scope -> corpus -> hash end to end. */
const knowledge = {
    listApproved: jest.fn(async (scope) =>
        CORPUS.filter(
            (d) =>
                d.category !== 'meta' &&
                scope.jurisdictions.includes(d.jurisdiction) &&
                scope.visibilities.includes(d.visibility),
        ),
    ),
} as unknown as KnowledgeService;

/** UK and ES have no table entry today; these entries are what a future approved region would be given. */
const FUTURE: SopScopeTable = {
    IE: {
        region: 'IE',
        jurisdictions: ['IE', 'all'],
        visibilities: ['all', 'ie_only'],
    },
    UK: { region: 'UK', jurisdictions: ['UK', 'all'], visibilities: ['all'] },
    ES: { region: 'ES', jurisdictions: ['ES', 'all'], visibilities: ['all'] },
};

const provider = new FullCorpusContext(knowledge);
const withEntries = new FullCorpusContext(knowledge);
withEntries.scopes = FUTURE;

describe('FullCorpusContext scope', () => {
    it('gives Ireland and no-branch users the same prompt: IE and shared SOPs, no UK/ES-only SOP', async () => {
        const ie = await provider.load({ branchRegion: 'IE' });
        const none = await provider.load({ branchRegion: null });
        expect([...ie.titles.keys()]).toEqual(['ie-only', 'shared']);
        expect(none.corpusHash).toBe(ie.corpusHash);
        expect(ie.systemPrompt).not.toContain('uk-sop text');
        expect(ie.systemPrompt).not.toContain('es-sop text');
    });

    it.each(['UK', 'ES'] as const)(
        'gives %s no SOP at all while it has no scope entry (fails closed)',
        async (region) => {
            const built = await provider.load({ branchRegion: region });
            expect(built.documents).toBe(0);
        },
    );

    it.each(['UK', 'ES'] as const)(
        'never gives %s an Irish-only or Irish-jurisdiction SOP once it has an entry',
        async (region) => {
            const built = await withEntries.load({ branchRegion: region });
            expect([...built.titles.keys()]).toEqual(
                ['shared', region === 'UK' ? 'uk-sop' : 'es-sop'].sort(),
            );
            expect(built.systemPrompt).not.toContain('ie-only text');
        },
    );

    it('never puts a meta document in the prompt', async () => {
        for (const branchRegion of ['IE', 'UK', 'ES', null] as const) {
            const built = await withEntries.load({ branchRegion });
            expect(built.titles.has('readme')).toBe(false);
            expect(built.systemPrompt).not.toContain('readme text');
        }
    });

    it('gives different scopes different corpus hashes, so the answer cache is scoped', async () => {
        const hashes = await Promise.all(
            (['IE', 'UK', 'ES'] as const).map(
                async (branchRegion) =>
                    (await withEntries.load({ branchRegion })).corpusHash,
            ),
        );
        expect(new Set(hashes).size).toBe(3);
    });
});
