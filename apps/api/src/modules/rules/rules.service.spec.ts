import { ConflictException, NotFoundException } from '@nestjs/common';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
    evaluateOffers,
    productRuleFacts,
    RuleSetSchema,
    strictestLimit,
    type RawProduct,
    type RuleSet,
} from '@goldilocks/shared-types';
import { Prisma } from '../../../prisma/generated/client';
import { RulesService } from './rules.service';

type Row = Record<string, unknown>;

/** Just enough of the three tables, kept in memory, to run the service end to end. */
function fakePrisma() {
    const tables: Record<string, Row[]> = { set: [], version: [], rule: [] };
    let id = 0;
    const matches = (row: Row, where: Row = {}) =>
        Object.entries(where).every(
            ([key, value]) => key === 'ruleSet' || row[key] === value,
        );
    /** As the database returns it: Decimal columns as Decimals, empty columns as null. */
    const stored = (data: Row): Row => {
        const row: Row = {
            branch: null,
            ruleKey: null,
            offerId: null,
            productId: null,
            otherProductId: null,
            premiumPercent: null,
            maxBudget: null,
            minPremiumPercent: null,
            effectiveFrom: null,
            effectiveUntil: null,
            ...data,
        };
        for (const key of [
            'premiumPercent',
            'maxBudget',
            'minPremiumPercent',
        ]) {
            if (row[key] !== null) {
                row[key] = new Prisma.Decimal(row[key] as string);
            }
        }
        return row;
    };
    const prisma = {
        ruleSet: {
            upsert: () => {
                tables.set[0] ??= { id: ++id, key: 'sales' };
                return Promise.resolve(tables.set[0]);
            },
        },
        ruleSetVersion: {
            findMany: () =>
                Promise.resolve(
                    [...tables.version].sort(
                        (a, b) => Number(b.version) - Number(a.version),
                    ),
                ),
            findFirst: ({
                where,
                include,
            }: {
                where: Row;
                include?: unknown;
            }) => {
                const row = [...tables.version]
                    .sort((a, b) => Number(b.version) - Number(a.version))
                    .find((v) => matches(v, where));
                if (!row) return Promise.resolve(null);
                return Promise.resolve(
                    include
                        ? {
                              ...row,
                              rules: tables.rule.filter(
                                  (r) => r.versionId === row.id,
                              ),
                          }
                        : { ...row },
                );
            },
            create: ({ data }: { data: Row }) => {
                const row = {
                    id: ++id,
                    revision: 1,
                    effectiveFrom: null,
                    publishedBy: null,
                    publishedAt: null,
                    rolledBackBy: null,
                    rolledBackAt: null,
                    updatedAt: new Date(),
                    ...data,
                };
                tables.version.push(row);
                return Promise.resolve({ ...row });
            },
            updateMany: ({ where, data }: { where: Row; data: Row }) => {
                const rows = tables.version.filter((v) => matches(v, where));
                rows.forEach((row) => Object.assign(row, data));
                return Promise.resolve({ count: rows.length });
            },
        },
        rule: {
            createMany: ({ data }: { data: Row[] }) => {
                tables.rule.push(...data.map(stored));
                return Promise.resolve({ count: data.length });
            },
            deleteMany: ({ where }: { where: Row }) => {
                tables.rule = tables.rule.filter((r) => !matches(r, where));
                return Promise.resolve({});
            },
        },
        $transaction: <T>(run: (tx: unknown) => Promise<T>) => run(prisma),
    };
    return prisma;
}

const rules = (minimum: string): RuleSet =>
    RuleSetSchema.parse({
        offers: [
            {
                id: 'swap',
                kind: 'swap',
                quantity: 32,
                premium: { mode: 'match', productId: 'GOLD-1KG' },
            },
            {
                id: 'deal',
                kind: 'offer',
                premium: { mode: 'fixed', percent: '3.25' },
                maxBudget: 20000.5,
            },
            { id: 'fit', kind: 'best-fit' },
        ],
        offerRules: {
            all: [
                {
                    id: 'o1',
                    when: {
                        kind: 'group',
                        combinator: 'and',
                        children: [
                            {
                                kind: 'rule',
                                field: 'metal',
                                operator: 'eq',
                                value: 'gold',
                            },
                        ],
                    },
                    offerId: 'swap',
                    effectiveFrom: '2027-01-01T00:00:00.000Z',
                },
            ],
            cork: [
                {
                    id: 'c1',
                    when: { kind: 'group', combinator: 'and', children: [] },
                    offerId: 'deal',
                },
            ],
        },
        fallbacks: { all: 'fit' },
        limits: {
            all: [
                {
                    id: 'l1',
                    when: {
                        kind: 'rule',
                        field: 'metal',
                        operator: 'eq',
                        value: 'gold',
                    },
                    minPremiumPercent: minimum,
                },
            ],
        },
    });

const product = {
    sku: 'GOLD-1OZ',
    name: '1oz gold bar',
    metalType: 'GOLD',
    weight: 31.1,
    category: 'BAR',
} as RawProduct;

describe('RulesService', () => {
    let audit: { record: jest.Mock };
    let service: RulesService;
    const now = new Date('2027-02-01T00:00:00.000Z');
    const later = new Date('2027-03-01T00:00:00.000Z');

    beforeEach(() => {
        audit = { record: jest.fn().mockResolvedValue(undefined) };
        service = new RulesService(fakePrisma() as never, audit as never);
    });

    const minimum = async (at = later) => {
        const active = await service.activeRules(at);
        if (!active) return null;
        return strictestLimit(active.rules, productRuleFacts(product, true), {
            branch: 'dublin',
            at,
        })?.minPremiumPercent;
    };

    it('gives back the rules exactly as saved, Decimals included', async () => {
        const saved = await service.saveDraft(
            { version: 1, revision: 0, rules: rules('3.5') },
            'a@x.ie',
        );
        expect(saved).toMatchObject({
            version: 1,
            status: 'draft',
            revision: 1,
        });
        expect(saved.rules).toEqual(rules('3.5'));
    });

    it('changes evaluation only on publish, and back again on roll back', async () => {
        await service.saveDraft(
            { version: 1, revision: 0, rules: rules('3.5') },
            'a@x.ie',
        );
        expect(await minimum()).toBeNull();

        await service.publish({ version: 1, revision: 1 }, 'a@x.ie', now);
        expect(await minimum()).toBe('3.5');

        await service.saveDraft(
            { version: 2, revision: 0, rules: rules('5') },
            'b@x.ie',
        );
        expect(await minimum()).toBe('3.5');
        await service.publish({ version: 2, revision: 1 }, 'b@x.ie', now);
        expect(await minimum()).toBe('5');
        const active = await service.activeRules(later);
        expect(
            evaluateOffers(
                active!.rules,
                { metal: 'gold' },
                { branch: 'all', at: later },
            ).map((m) => m.offer.id),
        ).toEqual(['swap']);

        await service.rollBack(2, 'b@x.ie');
        expect(await minimum()).toBe('3.5');
        expect((await service.overview(later)).versions).toMatchObject([
            { version: 2, status: 'rolled-back', rolledBackBy: 'b@x.ie' },
            { version: 1, status: 'published', publishedBy: 'a@x.ie' },
        ]);
    });

    it('holds a version back until its effective date, and never dates it in the past', async () => {
        await service.saveDraft(
            { version: 1, revision: 0, rules: rules('3.5') },
            'a@x.ie',
        );
        const first = await service.publish(
            { version: 1, revision: 1, effectiveFrom: '2026-01-01T00:00:00Z' },
            'a@x.ie',
            now,
        );
        expect(first.effectiveFrom).toBe(now.toISOString());

        await service.saveDraft(
            { version: 2, revision: 0, rules: rules('5') },
            'a@x.ie',
        );
        await service.publish(
            { version: 2, revision: 1, effectiveFrom: later.toISOString() },
            'a@x.ie',
            now,
        );
        expect(await minimum(now)).toBe('3.5');
        expect(await minimum(later)).toBe('5');
    });

    it('refuses to save or publish over a newer draft', async () => {
        await service.saveDraft(
            { version: 1, revision: 0, rules: rules('3.5') },
            'a@x.ie',
        );
        await service.saveDraft(
            { version: 1, revision: 1, rules: rules('4') },
            'b@x.ie',
        );
        await expect(
            service.saveDraft(
                { version: 1, revision: 1, rules: rules('2') },
                'a@x.ie',
            ),
        ).rejects.toThrow(ConflictException);
        await expect(
            service.publish({ version: 1, revision: 1 }, 'a@x.ie', now),
        ).rejects.toThrow(ConflictException);
        expect((await service.version(1)).rules).toEqual(rules('4'));
    });

    it('refuses an editor who last saw an earlier version at the same revision', async () => {
        await service.saveDraft(
            { version: 1, revision: 0, rules: rules('3.5') },
            'a@x.ie',
        );
        await service.publish({ version: 1, revision: 1 }, 'b@x.ie', now);
        // No draft now: a new one has to name the next version.
        await expect(
            service.saveDraft(
                { version: 1, revision: 0, rules: rules('2') },
                'a@x.ie',
            ),
        ).rejects.toThrow(ConflictException);
        await service.saveDraft(
            { version: 2, revision: 0, rules: rules('5') },
            'b@x.ie',
        );

        await expect(
            service.publish({ version: 1, revision: 1 }, 'a@x.ie', now),
        ).rejects.toThrow(ConflictException);
        await expect(
            service.saveDraft(
                { version: 1, revision: 1, rules: rules('2') },
                'a@x.ie',
            ),
        ).rejects.toThrow(ConflictException);
        expect(await service.version(2)).toMatchObject({
            status: 'draft',
            revision: 1,
            rules: rules('5'),
        });
    });

    it('refuses what is not there or not published', async () => {
        await expect(
            service.publish({ version: 1, revision: 1 }, 'a@x.ie'),
        ).rejects.toThrow(ConflictException);
        await expect(service.rollBack(9, 'a@x.ie')).rejects.toThrow(
            NotFoundException,
        );
        await service.saveDraft(
            { version: 1, revision: 0, rules: rules('3.5') },
            'a@x.ie',
        );
        await expect(service.rollBack(1, 'a@x.ie')).rejects.toThrow(
            ConflictException,
        );
    });

    it('answers a second draft refused by the database as a conflict', async () => {
        const prisma = fakePrisma();
        prisma.ruleSetVersion.create = () =>
            Promise.reject(
                new Prisma.PrismaClientKnownRequestError('one draft', {
                    code: 'P2002',
                    clientVersion: 'test',
                }),
            );
        await expect(
            new RulesService(prisma as never, audit as never).saveDraft(
                { version: 1, revision: 0, rules: rules('3.5') },
                'a@x.ie',
            ),
        ).rejects.toThrow(ConflictException);
        const sql = readFileSync(
            join(
                __dirname,
                '../../../prisma/migrations/20261224170000_rules/migration.sql',
            ),
            'utf8',
        );
        expect(sql).toMatch(
            /CREATE UNIQUE INDEX "\w+" ON "rule_set_versions"\("ruleSetId"\) WHERE "status" = 'draft'/,
        );
    });

    it('audits each change inside its transaction', async () => {
        await service.saveDraft(
            { version: 1, revision: 0, rules: rules('3.5') },
            'a@x.ie',
        );
        await service.publish({ version: 1, revision: 1 }, 'a@x.ie', now);
        await service.rollBack(1, 'a@x.ie');
        const calls = audit.record.mock.calls as unknown[][];
        expect(calls.map((c) => c[2])).toEqual([
            'saved draft v1 (7 lines)',
            `published v1, in force from ${now.toISOString()}`,
            'rolled back v1',
        ]);
        expect(calls.every((c) => c[0] === 'a@x.ie' && c[3])).toBe(true);
    });
});
