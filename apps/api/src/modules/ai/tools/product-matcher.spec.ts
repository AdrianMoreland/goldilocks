import type { MetalType, Product } from '@goldilocks/shared-types';
import { matchProducts, parseWeightsGrams } from './product-matcher';

const product = (
    id: number,
    name: string,
    metalType: MetalType,
    weight: number,
    overrides: Partial<Product> = {},
): Product =>
    ({
        id,
        sku: `SKU${id}`,
        name,
        metalType,
        weight,
        isActive: true,
        spreadSell: 0.05,
        spreadBuy: -0.03,
        stock: 1,
        ...overrides,
    }) as Product;

const CATALOGUE: Product[] = [
    product(1, '1g Gold Bar', 'GOLD', 1),
    product(2, '1/10oz', 'GOLD', 3.1104),
    product(3, '10g Gold Bar', 'GOLD', 10),
    product(4, '1oz Krugerrand', 'GOLD', 31.1035),
    product(5, '1oz Gold Bar', 'GOLD', 31.1035),
    product(6, '1oz Maple Leaf', 'GOLD', 31.1035),
    product(7, '100g Gold Bar', 'GOLD', 100),
    product(8, '1oz Maple Leaf', 'SILVER', 31.1035),
    product(9, '1oz Krugerrand', 'SILVER', 31.1035),
    product(10, '100g Silver Bar', 'SILVER', 100),
    product(11, '1kg Silver Bar', 'SILVER', 1000),
    product(12, '1oz Platinum Bar', 'PLATINUM', 31.1035),
    product(13, '100g Gold Bar', 'GOLD', 100, { isActive: false }),
];

const names = (query: string, metal?: MetalType) =>
    matchProducts(CATALOGUE, query, metal).products.map(
        (p) => `${p.metalType} ${p.name}`,
    );

describe('parseWeightsGrams', () => {
    it.each([
        ['100g gold bar', [100]],
        ['100 g', [100]],
        ['2.5 grams', [2.5]],
        ['1kg', [1000]],
        ['1oz coin', [31.1035]],
        ['1 ounce', [31.1035]],
        ['1/10oz', [3.11035]],
        ['a 1oz or 100g bar', [31.1035, 100]],
        ['no weight here', []],
    ])('reads %s', (text, expected) => {
        const grams = parseWeightsGrams(text);
        expect(grams).toHaveLength(expected.length);
        grams.forEach((g, i) => expect(g).toBeCloseTo(expected[i], 3));
    });
});

describe('matchProducts', () => {
    it('finds a bar by metal and weight', () => {
        expect(names('100g gold bar')).toEqual(['GOLD 100g Gold Bar']);
        expect(names('how much is a 100g bar of gold?')).toEqual([
            'GOLD 100g Gold Bar',
        ]);
    });

    it('takes the metal from the argument when the text does not name one', () => {
        expect(names('100g bar', 'SILVER')).toEqual(['SILVER 100g Silver Bar']);
    });

    it('finds a named coin, and distinguishes it by metal', () => {
        expect(names('gold krugerrand')).toEqual(['GOLD 1oz Krugerrand']);
        expect(names('silver 1oz krugerrand')).toEqual([
            'SILVER 1oz Krugerrand',
        ]);
    });

    it('finds the 1/10 oz coin through either spelling of its weight', () => {
        expect(names('1/10oz gold')).toEqual(['GOLD 1/10oz']);
        expect(names('gold 3.11g')).toEqual(['GOLD 1/10oz']);
    });

    it('returns several products when several fit, so the reply can list them', () => {
        const result = matchProducts(CATALOGUE, '1oz gold');
        expect(result.products.map((p) => p.name).sort()).toEqual([
            '1oz Gold Bar',
            '1oz Krugerrand',
            '1oz Maple Leaf',
        ]);
        expect(result.ambiguous).toBe(true);
    });

    it('tells a bar from a coin when the request says which', () => {
        expect(names('1oz gold bar')).toEqual(['GOLD 1oz Gold Bar']);
        expect(names('1oz gold coin').sort()).toEqual([
            'GOLD 1oz Krugerrand',
            'GOLD 1oz Maple Leaf',
        ]);
    });

    it('never offers an inactive product', () => {
        expect(names('100g gold bar')).not.toContain('GOLD 100g Gold Bar ');
        expect(
            matchProducts(CATALOGUE, '100g gold bar').products.every(
                (p) => p.isActive,
            ),
        ).toBe(true);
    });

    it('matches nothing for a request too broad to be a lookup', () => {
        expect(names('gold')).toEqual([]);
        expect(names('what do you have')).toEqual([]);
        expect(names('')).toEqual([]);
    });

    it('matches nothing when a named product does not exist', () => {
        expect(names('gold unobtainium bar')).toEqual([]);
        expect(names('500g gold bar')).toEqual([]);
    });
});

describe('matchProducts bonded wording', () => {
    const SILVER: Product[] = [
        product(20, '1 kg Silver Bonded Bar', 'SILVER', 1000),
        product(21, '1 kg Silver Bar', 'SILVER', 1000),
        product(22, '100 oz Silver Bonded Bar', 'SILVER', 3110.35),
    ];
    const pick = (query: string) =>
        matchProducts(SILVER, query).products.map((p) => p.name);

    it('"non bonded" and "non-bonded" return only the standard bar', () => {
        expect(pick('1kg non bonded silver bar')).toEqual(['1 kg Silver Bar']);
        expect(pick('1kg non-bonded silver bar')).toEqual(['1 kg Silver Bar']);
    });

    it('"bonded" returns only the bonded bar', () => {
        expect(pick('1kg bonded silver bar')).toEqual([
            '1 kg Silver Bonded Bar',
        ]);
    });
});

describe('matchProducts live-catalogue phrases', () => {
    const LIVE: Product[] = [
        product(30, '1 oz Gold Bar', 'GOLD', 31.1035),
        product(31, '1 oz Gold Bonded Bar', 'GOLD', 31.1035),
        product(32, '1 oz PAMP Gold Bar', 'GOLD', 31.1035),
        product(33, '100 g Gold CombiBar', 'GOLD', 100),
        product(34, '10 g PAMP Diwali Lakshmi Gold Bar', 'GOLD', 10),
        product(35, 'Sovereign', 'GOLD', 7.98),
        product(36, 'Half Sovereign', 'GOLD', 3.99),
        product(37, 'Quarter Sovereign', 'GOLD', 1.996),
        product(38, '1oz Maple Leaf', 'GOLD', 31.1035),
        product(39, '1oz Maple Leaf', 'SILVER', 31.1035),
        product(40, '1/2oz Krugerrand', 'GOLD', 15.5517),
        product(41, '1/4oz Krugerrand', 'GOLD', 7.7759),
        product(42, '1oz Krugerrand', 'GOLD', 31.1035),
        product(43, 'Hand Made Silver Bar 1kg', 'SILVER', 1000),
        product(44, 'Handmade Silver Bar 500g', 'SILVER', 500),
        product(45, '1/10oz Maple Leaf', 'GOLD', 3.1104),
    ];
    const pick = (query: string, metal?: MetalType) =>
        matchProducts(LIVE, query, metal).products.map((p) => p.name);

    it('keeps bonded and non-bonded apart', () => {
        expect(pick('1oz non bonded gold bar')).not.toContain(
            '1 oz Gold Bonded Bar',
        );
        expect(pick('1oz bonded gold bar')).toEqual(['1 oz Gold Bonded Bar']);
    });

    it('finds PAMP, CombiBar and Diwali by brand word', () => {
        expect(pick('pamp gold bar 1oz')).toEqual(['1 oz PAMP Gold Bar']);
        expect(pick('100g combibar')).toEqual(['100 g Gold CombiBar']);
        expect(pick('diwali gold 10g')).toEqual([
            '10 g PAMP Diwali Lakshmi Gold Bar',
        ]);
    });

    it('tells the sovereign sizes apart', () => {
        expect(pick('gold sovereign')).toEqual(['Sovereign']);
        expect(pick('gold half sovereign')).toEqual(['Half Sovereign']);
        expect(pick('quarter sovereign gold')).toEqual(['Quarter Sovereign']);
    });

    it('asks which metal for a design struck in more than one', () => {
        const result = matchProducts(LIVE, 'maple leaf 1oz');
        expect(result.needsMetal).toBe(true);
        expect(matchProducts(LIVE, 'gold maple leaf 1oz').needsMetal).toBe(
            false,
        );
    });

    it('finds fractional coins by fraction or grams', () => {
        expect(pick('1/2oz krugerrand')).toEqual(['1/2oz Krugerrand']);
        expect(pick('1/4 oz kruger gold')).toEqual(['1/4oz Krugerrand']);
    });

    it('finds hand-made silver however it is spelled', () => {
        expect(pick('hand made silver bar 1kg')).toEqual([
            'Hand Made Silver Bar 1kg',
        ]);
        expect(pick('handmade silver bar 500g')).toEqual([
            'Handmade Silver Bar 500g',
        ]);
    });

    it('never returns inactive, deleted or zero-spread rows, whatever stock says', () => {
        const rows: Product[] = [
            product(50, '1oz Gold Bar', 'GOLD', 31.1035, { isActive: false }),
            product(52, '1oz Gold Bar', 'GOLD', 31.1035, {
                spreadSell: 0,
                spreadBuy: 0,
            }),
            product(53, '1oz Gold Bar', 'GOLD', 31.1035, { stock: 0 }),
        ];
        const found = matchProducts(rows, '1oz gold bar').products;
        expect(found.map((p) => p.id)).toEqual([53]);
    });

    // Deleted rows are removed upstream (ProductsService.getRawProducts), so the matcher never sees them.

    it('finds a half or quarter sovereign however the size is written', () => {
        for (const q of [
            '1/2 oz sovereign',
            '1/2 sovereign',
            '½ sovereign',
            'half sovereign gold',
        ])
            expect(pick(q)).toEqual(['Half Sovereign']);
        for (const q of [
            'quarter sovereign',
            '1/4 sovereign',
            '¼ sovereign',
            '1/4 oz sovereign',
        ])
            expect(pick(q)).toEqual(['Quarter Sovereign']);
    });

    it('finds a fractional maple leaf', () => {
        expect(pick('1/10 oz gold maple')).toEqual(['1/10oz Maple Leaf']);
    });
});

describe('matchProducts Britannia across four metals', () => {
    // The live catalogue: one "1oz Britannia" row per metal (ids as in production).
    const BRITANNIAS: Product[] = [
        product(74, '1oz Britannia', 'GOLD', 31.1035, {
            spreadSell: 0.065,
            spreadBuy: -0.0375,
        }),
        product(103, '1oz Britannia', 'SILVER', 31.1035),
        product(132, '1oz Britannia', 'PLATINUM', 31.1035),
        product(161, '1oz Britannia', 'PALLADIUM', 31.1035),
    ];

    it('asks which metal for an unqualified "1oz Britannia", naming all four', () => {
        const result = matchProducts(BRITANNIAS, '1oz Britannia');
        expect(result.needsMetal).toBe(true);
        expect(result.metals.sort()).toEqual([
            'GOLD',
            'PALLADIUM',
            'PLATINUM',
            'SILVER',
        ]);
        expect(result.products).toHaveLength(4);
    });

    it.each([
        ['gold', 74],
        ['silver', 103],
        ['platinum', 132],
        ['palladium', 161],
    ] as const)(
        'resolves "1oz %s Britannia" to that metal only',
        (metal, id) => {
            const result = matchProducts(BRITANNIAS, `1oz ${metal} Britannia`);
            expect(result.products.map((p) => p.id)).toEqual([id]);
            expect(result.needsMetal).toBe(false);
        },
    );

    it('resolves through the metal argument too', () => {
        const result = matchProducts(BRITANNIAS, '1oz Britannia', 'SILVER');
        expect(result.products.map((p) => p.id)).toEqual([103]);
        expect(result.needsMetal).toBe(false);
    });

    it('leaves out inactive and zero-spread Britannias when working out the metals', () => {
        const rows = [
            BRITANNIAS[0],
            { ...BRITANNIAS[1], isActive: false },
            { ...BRITANNIAS[2], spreadSell: 0, spreadBuy: 0 },
            BRITANNIAS[3],
        ];
        const result = matchProducts(rows, 'britannias 1oz');
        expect(result.metals.sort()).toEqual(['GOLD', 'PALLADIUM']);
        expect(result.products.map((p) => p.id)).toEqual([74, 161]);
    });

    it('works out the metals on every match, not only the ones returned', () => {
        // Nine gold rows sort ahead of the one silver row, which falls past the eight returned.
        const rows = [
            ...'ABCDEFGHI'
                .split('')
                .map((l, i) => product(200 + i, `Eagle ${l}`, 'GOLD', 31.1035)),
            product(299, 'Eagle Z', 'SILVER', 31.1035),
        ];
        const result = matchProducts(rows, '1oz eagle');
        expect(result.products).toHaveLength(8);
        expect(result.products.every((p) => p.metalType === 'GOLD')).toBe(true);
        expect(result.needsMetal).toBe(true);
        expect(result.metals).toEqual(['GOLD', 'SILVER']);
    });
});
