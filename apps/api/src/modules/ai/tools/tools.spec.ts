import { Logger } from '@nestjs/common';
import { z } from 'zod';
import type { MetalType, Product } from '@goldilocks/shared-types';
import type {
    MarketDataService,
    PricedCatalogue,
    QuotedSpot,
} from '../../market-data/market-data.service';
import type { AiTool, AiToolContext } from './ai-tool.port';
import { FindProductPricesTool } from './find-product-prices.tool';
import { GetSpotTool } from './get-spot.tool';
import { ToolRegistry } from './tool.registry';
import { collectFacts } from './tool-facts';
import { findUnverifiedAmounts } from '../amount-check';
import {
    FIXTURE_PRODUCTS,
    fixtureMarketData,
    fixtureProduct,
} from '../eval/price-fixture';

const NOW = new Date('2026-10-01T10:05:00.000Z');
const CONTEXT: AiToolContext = { spotOverrides: {}, now: NOW };

const product = (
    id: number,
    name: string,
    metalType: MetalType,
    weight: number,
    priceSell: number,
    priceBuy: number,
    stock = 8,
): Product =>
    ({
        id,
        sku: `SKU${id}`,
        name,
        metalType,
        weight,
        priceSell,
        priceSellVatExcl: priceSell,
        priceBuy,
        vatRate: 0,
        stock,
        isActive: true,
    }) as Product;

const spot = (
    metalType: MetalType,
    usedEur: number,
    extra: Partial<QuotedSpot> = {},
): QuotedSpot => ({
    metalType,
    usedEur,
    liveEur: usedEur,
    overridden: false,
    timestamp: '2026-10-01T10:00:00.000Z',
    isFallback: false,
    ...extra,
});

function catalogue(overrides: Partial<PricedCatalogue> = {}): PricedCatalogue {
    return {
        products: [
            product(1, '100g Gold Bar', 'GOLD', 100, 10_120, 9_780, 8),
            product(2, '1oz Krugerrand', 'GOLD', 31.1035, 3_320, 3_090, 0),
            product(3, '100g Silver Bar', 'SILVER', 100, 135, 110),
        ],
        spots: [spot('GOLD', 3000), spot('SILVER', 35)],
        degradedMetals: [],
        ...overrides,
    };
}

function marketData(result: PricedCatalogue = catalogue()) {
    const getPricedCatalogue = jest.fn(async () => result);
    return {
        service: { getPricedCatalogue } as unknown as MarketDataService,
        getPricedCatalogue,
    };
}

describe('findProductPrices', () => {
    it('gives the premium over spot as a finished percentage, and none for a product with no selling price', async () => {
        const premiums = async (query: string, metal?: string) => {
            const tool = new FindProductPricesTool(fixtureMarketData());
            const result = (await tool.run(
                tool.schema.parse({ query, metal }),
                CONTEXT,
            )) as { products: { premiumPercent: number | null }[] };
            return result.products.map((p) => p.premiumPercent);
        };
        expect(await premiums('1oz gold bar')).toEqual([3.5]);
        expect(await premiums('1oz Britannia', 'SILVER')).toEqual([15]);

        const unpriced = {
            ...product(9, '1oz Gold Bar', 'GOLD', 31.1035, 0, 3_000),
            spreadSell: 0,
            spreadBuy: -0.02,
        };
        const tool = new FindProductPricesTool(
            marketData(catalogue({ products: [unpriced] })).service,
        );
        expect(
            await tool.run(
                tool.schema.parse({ query: '1oz gold bar' }),
                CONTEXT,
            ),
        ).toMatchObject({ products: [{ price: null, premiumPercent: null }] });
    });

    it('returns the table prices as finished figures: price (customer pays) and buyback (we pay)', async () => {
        const { service } = marketData();
        const tool = new FindProductPricesTool(service);

        const result = (await tool.run(
            tool.schema.parse({ query: '100g gold bar' }),
            CONTEXT,
        )) as Record<string, unknown>;

        expect(result).toMatchObject({
            matchCount: 1,
            quantity: 1,
            products: [
                {
                    name: '100g Gold Bar',
                    metal: 'GOLD',
                    weightGrams: 100,
                    price: 10_120,
                    buyback: 9_780,
                    inStock: true,
                },
            ],
        });
        expect(result.products).toEqual([
            expect.not.objectContaining({
                totalPrice: expect.anything() as unknown,
            }),
        ]);
    });

    it('names the metal on every product and asks which metal when a design fits two', async () => {
        const { service } = marketData();
        const tool = new FindProductPricesTool(service);

        const result = (await tool.run(
            tool.schema.parse({ query: '100g gold bar' }),
            CONTEXT,
        )) as { products: { label: string; metal: string }[] };
        expect(result.products[0].label).toBe('gold 100g Gold Bar');
        expect(result.products.every((p) => p.metal && p.label)).toBe(true);
    });

    it('does not quote a side whose spread is 0, and keeps the priced side', async () => {
        const base = catalogue().products[0];
        for (const [spreads, nullKey, keptKey] of [
            [{ spreadSell: 0, spreadBuy: -0.03 }, 'price', 'buyback'],
            [{ spreadSell: 0.05, spreadBuy: 0 }, 'buyback', 'price'],
        ] as const) {
            const { service } = marketData(
                catalogue({ products: [{ ...base, ...spreads }] }),
            );
            const tool = new FindProductPricesTool(service);
            const result = (await tool.run(
                tool.schema.parse({ query: '100g gold bar', quantity: 2 }),
                CONTEXT,
            )) as { products: Record<string, unknown>[] };
            expect(result.products[0][nullKey]).toBeNull();
            expect(result.products[0][keptKey]).not.toBeNull();
            expect(result.products[0].note).toMatch(/not priced/);
        }
    });

    it('works out totals itself for a quantity, so the model never multiplies', async () => {
        const { service } = marketData();
        const tool = new FindProductPricesTool(service);

        const result = (await tool.run(
            tool.schema.parse({ query: '100g gold bar', quantity: 3 }),
            CONTEXT,
        )) as { products: { totalPrice: number; totalBuyback: number }[] };

        expect(result.products[0]).toMatchObject({
            totalPrice: 30_360,
            totalBuyback: 29_340,
        });
    });

    it('reports availability as a yes/no, never the stock count', async () => {
        const { service } = marketData();
        const tool = new FindProductPricesTool(service);

        const result = await tool.run(
            tool.schema.parse({ query: 'gold krugerrand' }),
            CONTEXT,
        );

        expect(JSON.stringify(result)).toContain('"inStock":false');
        expect(JSON.stringify(result)).not.toMatch(/"stock"/);
    });

    it('quotes from the manual spot when the staff member set one, and says so', async () => {
        const { service, getPricedCatalogue } = marketData(
            catalogue({
                spots: [
                    spot('GOLD', 3100, { overridden: true, liveEur: 3000 }),
                    spot('SILVER', 35),
                ],
            }),
        );
        const tool = new FindProductPricesTool(service);

        const result = (await tool.run(
            tool.schema.parse({ query: '100g gold bar' }),
            { spotOverrides: { GOLD: 3100 }, now: NOW },
        )) as { spot: { source: string; eurPerTroyOunce: number }[] };

        expect(getPricedCatalogue).toHaveBeenCalledWith({ GOLD: 3100 });
        expect(result.spot).toEqual([
            expect.objectContaining({
                source: 'manual',
                eurPerTroyOunce: 3100,
            }),
        ]);
    });

    it('says plainly when nothing matches, and tells the model not to guess', async () => {
        const { service } = marketData();
        const tool = new FindProductPricesTool(service);

        const result = (await tool.run(
            tool.schema.parse({ query: '500g gold bar' }),
            CONTEXT,
        )) as { matchCount: number; note: string };

        expect(result.matchCount).toBe(0);
        expect(result.note).toMatch(/do not guess/i);
    });

    it('flags several matches so the reply lists them or asks', async () => {
        const { service } = marketData(
            catalogue({
                products: [
                    product(1, '1oz Krugerrand', 'GOLD', 31.1035, 3_320, 3_090),
                    product(2, '1oz Maple Leaf', 'GOLD', 31.1035, 3_330, 3_095),
                ],
            }),
        );
        const tool = new FindProductPricesTool(service);

        const result = (await tool.run(
            tool.schema.parse({ query: '1oz gold coin' }),
            CONTEXT,
        )) as { matchCount: number; note: string };

        expect(result.matchCount).toBe(2);
        expect(result.note).toMatch(/several/i);
    });

    it('marks a spot that may be out of date', async () => {
        const { service } = marketData(
            catalogue({
                spots: [
                    spot('GOLD', 3000, {
                        timestamp: '2026-10-01T09:00:00.000Z',
                    }),
                    spot('SILVER', 35),
                ],
            }),
        );
        const tool = new FindProductPricesTool(service);

        const result = (await tool.run(
            tool.schema.parse({ query: '100g gold bar' }),
            CONTEXT,
        )) as { spot: { mayBeOutOfDate: boolean; ageMinutes: number }[] };

        expect(result.spot[0]).toMatchObject({
            mayBeOutOfDate: true,
            ageMinutes: 65,
        });
    });
});

describe('findProductPrices when the metal is not named (D-33)', () => {
    const GOLD = fixtureProduct('1oz Britannia', 'GOLD');
    const OTHERS = (['SILVER', 'PLATINUM', 'PALLADIUM'] as const).map((m) =>
        fixtureProduct('1oz Britannia', m),
    );

    /** The fixture market, with the gold Britannia changed or removed. */
    function withGold(change: Partial<Product> | 'missing') {
        const real = fixtureMarketData(NOW);
        return {
            getPricedCatalogue: async () => {
                const priced = await real.getPricedCatalogue({});
                return {
                    ...priced,
                    products: priced.products.flatMap((p) =>
                        p.id !== GOLD.id
                            ? [p]
                            : change === 'missing'
                              ? []
                              : [{ ...p, ...change }],
                    ),
                };
            },
        } as unknown as MarketDataService;
    }

    const ask = (service: MarketDataService, query: string, extra = {}) => {
        const tool = new FindProductPricesTool(service);
        return tool.run(
            tool.schema.parse({ query, ...extra }),
            CONTEXT,
        ) as Promise<Record<string, unknown>>;
    };

    /** Every number anywhere in a tool result. */
    const numbersOf = (result: unknown) => collectFacts([result]).numbers;

    it('fixes the four live Britannia rows, one per metal', () => {
        expect(
            FIXTURE_PRODUCTS.filter((p) => p.name === '1oz Britannia').map(
                (p) => [p.id, p.metalType, p.spreadSell, p.spreadBuy],
            ),
        ).toEqual([
            [74, 'GOLD', 0.065, -0.0375],
            [103, 'SILVER', 0.15, -0.1],
            [132, 'PLATINUM', 0.08, -0.05],
            [161, 'PALLADIUM', 0.09, -0.06],
        ]);
    });

    it('asks which metal for "1oz Britannia" and gives only the gold price, as a conditional example', async () => {
        const result = await ask(fixtureMarketData(NOW), '1oz Britannia');

        expect(result.clarifyMetal).toBe(true);
        expect((result.candidateMetals as string[]).sort()).toEqual([
            'GOLD',
            'PALLADIUM',
            'PLATINUM',
            'SILVER',
        ]);
        expect(result.conditionalGold).toEqual(
            expect.objectContaining({
                conditional: true,
                metal: 'GOLD',
                label: 'gold 1oz Britannia',
                price: GOLD.priceSell,
                priceExVat: GOLD.priceSellVatExcl,
                buyback: GOLD.priceBuy,
                vatRatePercent: 0,
            }),
        );
        expect(result.products).toBeUndefined();
        // The candidates name the choices and carry no price.
        for (const c of result.candidates as Record<string, unknown>[]) {
            expect(Object.keys(c).sort()).toEqual([
                'label',
                'metal',
                'name',
                'weightGrams',
            ]);
        }
        expect(
            (result.spot as { metal: string }[]).map((s) => s.metal),
        ).toEqual(['GOLD']);
        expect(result.note).toMatch(/which metal/i);
        expect(result.note).toMatch(
            /If you mean the gold 1oz Britannia, the price is €<price>/,
        );
        expect(result.note).toMatch(/never present gold as the answer/i);
    });

    it('returns no figure for silver, platinum or palladium', async () => {
        const result = await ask(fixtureMarketData(NOW), '1oz Britannia', {
            quantity: 2,
        });
        const numbers = numbersOf(result);
        expect(numbers).toContain(GOLD.priceSell);
        expect(numbers).toContain(GOLD.priceSell * 2);
        for (const other of OTHERS) {
            for (const figure of [
                other.priceSell,
                other.priceSellVatExcl,
                other.priceBuy,
                other.priceSell * 2,
                other.priceBuy * 2,
            ]) {
                expect(numbers).not.toContain(figure);
            }
        }
        // Nor the other metals' spot, from which a price could be worked out.
        const silverSpot = (
            await fixtureMarketData(NOW).getPricedCatalogue({})
        ).spots.find((s) => s.metalType === 'SILVER')!.usedEur;
        expect(numbers).not.toContain(silverSpot);
    });

    it.each([
        // Not a candidate at all: the matcher never offers these rows.
        ['missing', 'missing' as const, false],
        ['inactive', { isActive: false }, false],
        ['zero-spread', { spreadSell: 0, spreadBuy: 0 }, false],
        // Still a gold Britannia we buy back, so still a metal to ask about, but with no selling price to quote.
        ['unpriced on the selling side', { spreadSell: 0 }, true],
    ])(
        'asks only, with no price at all, when the gold one is %s',
        async (_why, change, goldIsCandidate) => {
            const result = await ask(withGold(change), '1oz Britannia');
            expect(result.clarifyMetal).toBe(true);
            expect(result.conditionalGold).toBeNull();
            expect(result.spot).toEqual([]);
            expect(result.note).toMatch(/no price is given/i);
            expect(
                (result.candidates as { metal: string }[]).some(
                    (c) => c.metal === 'GOLD',
                ),
            ).toBe(goldIsCandidate);
            // Only the count, the quantity and the weight are left: no euro figure of any metal.
            expect(new Set(numbersOf(result))).toEqual(
                new Set([result.matchCount, 1, GOLD.weight]),
            );
        },
    );

    it.each([
        ['gold', 'GOLD'],
        ['silver', 'SILVER'],
        ['platinum', 'PLATINUM'],
        ['palladium', 'PALLADIUM'],
    ] as const)(
        'quotes only that metal when the request says %s',
        async (word, metal) => {
            const wanted = fixtureProduct('1oz Britannia', metal);
            for (const result of [
                await ask(fixtureMarketData(NOW), `1oz ${word} Britannia`),
                await ask(fixtureMarketData(NOW), '1oz Britannia', { metal }),
            ]) {
                expect(result.clarifyMetal).toBeUndefined();
                expect(result.conditionalGold).toBeUndefined();
                const products = result.products as Record<string, unknown>[];
                expect(products).toHaveLength(1);
                expect(products[0]).toEqual(
                    expect.objectContaining({
                        metal,
                        price: wanted.priceSell,
                        buyback: wanted.priceBuy,
                    }),
                );
            }
        },
    );

    it('still leaves out an inactive or zero-spread row when the metal is named', async () => {
        for (const change of [
            { isActive: false },
            { spreadSell: 0, spreadBuy: 0 },
        ]) {
            const result = await ask(withGold(change), 'gold 1oz Britannia');
            expect(result.matchCount).toBe(0);
        }
    });

    it('lets the figure check accept the conditional gold price and flag a silver one', async () => {
        const result = await ask(fixtureMarketData(NOW), '1oz Britannia');
        const allowed = new Set(collectFacts([result]).numbers);
        const silver = OTHERS[0];

        const reply = `Could you confirm which metal you're interested in? If you mean the gold 1oz Britannia, the price is €${GOLD.priceSell.toFixed(2)}.`;
        expect(findUnverifiedAmounts(reply, allowed)).toEqual([]);

        const silverReply = `${reply} The silver one is €${silver.priceSell.toFixed(2)}.`;
        expect(findUnverifiedAmounts(silverReply, allowed)).toEqual([
            `€${silver.priceSell.toFixed(2)}`,
        ]);
    });
});

describe('getSpot', () => {
    it('reports the spot, when it was taken (Irish time) and whether it is fresh', async () => {
        const { service } = marketData();
        const tool = new GetSpotTool(service);

        const result = await tool.run({ metal: 'GOLD' }, CONTEXT);

        expect(result).toEqual({
            metal: 'GOLD',
            available: true,
            eurPerTroyOunce: 3000,
            source: 'live',
            asOfIrishTime: '01 Oct, 11:00',
            ageMinutes: 5,
            mayBeOutOfDate: false,
        });
    });

    it('treats a fallback price as possibly out of date, and an unavailable metal as unavailable', async () => {
        const { service } = marketData(
            catalogue({
                spots: [
                    spot('GOLD', 3000, { isFallback: true }),
                    spot('SILVER', 0, { timestamp: null }),
                ],
            }),
        );
        const tool = new GetSpotTool(service);

        expect(await tool.run({ metal: 'GOLD' }, CONTEXT)).toMatchObject({
            mayBeOutOfDate: true,
        });
        expect(await tool.run({ metal: 'SILVER' }, CONTEXT)).toMatchObject({
            available: false,
            asOfIrishTime: null,
        });
    });
});

describe('ToolRegistry', () => {
    afterEach(() => jest.restoreAllMocks());

    const make = (...tools: AiTool[]) => new ToolRegistry(tools);
    const call = (name: string, args: unknown) => ({
        id: 'call_1',
        name,
        arguments: typeof args === 'string' ? args : JSON.stringify(args),
    });

    const registry = () => {
        const { service } = marketData();
        return make(
            new GetSpotTool(service),
            new FindProductPricesTool(service),
        );
    };

    it('offers the tools in a stable order, with JSON-schema parameters and no optional field marked required', () => {
        const specs = registry().specs();

        expect(specs.map((s) => s.name)).toEqual([
            'findProductPrices',
            'getSpot',
        ]);
        const find = specs[0].parameters as {
            properties: Record<string, unknown>;
            required: string[];
            $schema?: string;
        };
        expect(Object.keys(find.properties)).toEqual([
            'query',
            'metal',
            'quantity',
        ]);
        expect(find.required).toEqual(['query']);
        expect(find.$schema).toBeUndefined();
        expect(JSON.stringify(registry().specs())).toBe(
            JSON.stringify(registry().specs()),
        );
    });

    it('runs a valid call and returns its result as JSON', async () => {
        const outcome = await registry().execute(
            call('getSpot', { metal: 'GOLD' }),
            CONTEXT,
        );

        expect(outcome.ok).toBe(true);
        expect(JSON.parse(outcome.content)).toMatchObject({
            metal: 'GOLD',
            eurPerTroyOunce: 3000,
        });
    });

    it.each([
        ['an unknown tool', call('deleteEverything', {})],
        ['arguments that are not JSON', call('getSpot', '{not json')],
        [
            'arguments that fail validation',
            call('getSpot', { metal: 'COPPER' }),
        ],
        ['a missing required argument', call('findProductPrices', {})],
    ])(
        'answers %s with an error the model can relay, never a throw',
        async (_label, toolCall) => {
            const outcome = await registry().execute(toolCall, CONTEXT);

            expect(outcome.ok).toBe(false);
            expect(JSON.parse(outcome.content)).toHaveProperty('error');
        },
    );

    it('does not leak the cause of a failing lookup to the model', async () => {
        jest.spyOn(Logger.prototype, 'warn').mockImplementation(
            () => undefined,
        );
        const failing: AiTool = {
            name: 'boom',
            description: 'always fails',
            schema: z.object({}),
            run: () =>
                Promise.reject(
                    new Error('connection string postgres://secret'),
                ),
        };

        const outcome = await make(failing).execute(call('boom', {}), CONTEXT);

        expect(outcome.ok).toBe(false);
        expect(outcome.content).not.toContain('secret');
        expect(outcome.content).toMatch(/do not guess/i);
    });

    it('refuses to flood the prompt with an oversized result', async () => {
        const huge: AiTool = {
            name: 'huge',
            description: 'returns too much',
            schema: z.object({}),
            run: () => Promise.resolve({ blob: 'x'.repeat(10_000) }),
        };

        const outcome = await make(huge).execute(call('huge', {}), CONTEXT);

        expect(outcome.content.length).toBeLessThan(500);
        expect(outcome.content).toMatch(/too large/);
    });
});
