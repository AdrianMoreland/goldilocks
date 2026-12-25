import { TradeService } from './trade.service';
import {
    GRAMS_PER_TROY_OUNCE,
    MELT_CATEGORIES,
} from '@goldilocks/shared-types';

describe('TradeService.calculateCart VAT', () => {
    const SPOT = 50;
    const product = (name: string, vatRate: number) => ({
        id: 1,
        sku: 'X',
        name,
        metalType: 'SILVER',
        weight: GRAMS_PER_TROY_OUNCE * 100, // 100 oz
        vatRate,
    });

    const build = (found: ReturnType<typeof product>) =>
        new TradeService(
            {
                getLatest: jest.fn().mockResolvedValue({ priceEur: SPOT }),
            } as never,
            { findByIds: jest.fn().mockResolvedValue([found]) } as never,
        );

    const request = (
        transactionType: 'buying' | 'selling',
        percent: number,
    ) => ({
        metalType: 'SILVER' as const,
        transactionType,
        items: [{ productId: 1, percent, quantity: 1 }],
    });

    it('adds VAT to the price a customer pays for a regular product', async () => {
        const cart = await build(product('1kg Silver Bar', 0.23)).calculateCart(
            request('buying', 10),
        );
        // 100 oz at 50/oz = 5000, +10% premium, +23% VAT
        expect(cart.lines[0].unitPrice).toBe(Math.ceil(5000 * 1.1 * 1.23));
    });

    it('adds no VAT for a bonded product', async () => {
        const cart = await build(
            product('100 oz Silver Bonded Bar', 0.23),
        ).calculateCart(request('buying', 10));
        expect(cart.lines[0].unitPrice).toBe(5500);
    });

    it('never adds VAT to a buyback', async () => {
        const cart = await build(product('1kg Silver Bar', 0.23)).calculateCart(
            request('selling', 10),
        );
        expect(cart.lines[0].unitPrice).toBe(4500);
    });
});

describe('TradeService.calculateCart customSpot', () => {
    const price = (customSpot?: number) =>
        new TradeService(
            {
                getLatest: jest.fn().mockResolvedValue({ priceEur: 50 }),
            } as never,
            {
                findByIds: jest.fn().mockResolvedValue([
                    {
                        id: 1,
                        sku: 'X',
                        name: '100 oz Silver Bonded Bar',
                        metalType: 'SILVER',
                        weight: GRAMS_PER_TROY_OUNCE * 100,
                        vatRate: 0,
                    },
                ]),
            } as never,
        ).calculateCart({
            metalType: 'SILVER',
            transactionType: 'buying',
            customSpot,
            items: [{ productId: 1, percent: 10, quantity: 2 }],
        });

    it('prices the cart at the typed spot instead of the live one', async () => {
        const cart = await price(60);
        expect(cart.spot).toBe(60);
        // 100 oz at 60/oz = 6000, +10% premium
        expect(cart.lines[0].unitPrice).toBe(6600);
        expect(cart.totalPrice).toBe(13200);
    });

    it('uses the live spot when none is typed', async () => {
        const cart = await price();
        expect(cart.spot).toBe(50);
        expect(cart.lines[0].unitPrice).toBe(5500);
    });
});

describe('TradeService.calculateMelt rounding', () => {
    it('rounds the payout down, as it is money we pay out', async () => {
        const service = new TradeService(
            {
                getLatest: jest.fn().mockResolvedValue({ priceEur: 1000 }),
            } as never,
            {} as never,
        );
        const melt = await service.calculateMelt({
            category: Object.keys(MELT_CATEGORIES)[0] as never,
            weight: 1.234,
        });
        expect(melt.meltValue).toBe(Math.floor(melt.meltValue));
        expect(melt.meltValue).toBeGreaterThan(0);
    });
});

describe('TradeService.calculateCart product lookup', () => {
    const product = (id: number) => ({
        id,
        sku: `X${id}`,
        name: `Silver Bar ${id}`,
        metalType: 'SILVER',
        weight: GRAMS_PER_TROY_OUNCE,
        vatRate: 0.23,
    });
    const build = (found: ReturnType<typeof product>[]) => {
        const findByIds = jest.fn().mockResolvedValue(found);
        const service = new TradeService(
            {
                getLatest: jest.fn().mockResolvedValue({ priceEur: 50 }),
            } as never,
            { findByIds } as never,
        );
        return { service, findByIds };
    };
    const line = (productId: number) => ({
        productId,
        percent: 5,
        quantity: 1,
    });

    it('loads the products of a cart in one lookup over distinct ids', async () => {
        const { service, findByIds } = build([product(1), product(2)]);
        const cart = await service.calculateCart({
            metalType: 'SILVER',
            transactionType: 'buying',
            items: [line(1), line(2), line(1)],
        });
        expect(findByIds).toHaveBeenCalledTimes(1);
        expect(findByIds).toHaveBeenCalledWith([1, 2]);
        expect(cart.lines).toHaveLength(3);
    });

    it('still reports a product that was not found', async () => {
        const { service } = build([product(1)]);
        await expect(
            service.calculateCart({
                metalType: 'SILVER',
                transactionType: 'buying',
                items: [line(1), line(9)],
            }),
        ).rejects.toThrow('Product 9 not found.');
    });
});

describe('TradeService.calculateCart error cases', () => {
    const silverBar = {
        id: 1,
        sku: 'X1',
        name: 'Silver Bar',
        metalType: 'SILVER',
        weight: GRAMS_PER_TROY_OUNCE,
        vatRate: 0.23,
    };
    const build = (spot: unknown, found: unknown[] = [silverBar]) =>
        new TradeService(
            { getLatest: jest.fn().mockResolvedValue(spot) } as never,
            { findByIds: jest.fn().mockResolvedValue(found) } as never,
        );
    const cart = (
        transactionType: 'buying' | 'selling',
        percent: number,
        metalType: 'SILVER' | 'GOLD' = 'SILVER',
    ) => ({
        metalType,
        transactionType,
        items: [{ productId: 1, percent, quantity: 1 }],
    });

    it('rejects when no spot price is available', async () => {
        await expect(
            build(null).calculateCart(cart('buying', 5)),
        ).rejects.toThrow('No spot price available for SILVER.');
    });

    it('rejects a product of another metal', async () => {
        await expect(
            build({ priceEur: 50 }).calculateCart(cart('buying', 5, 'GOLD')),
        ).rejects.toThrow('Silver Bar is not a GOLD product.');
    });

    it('rejects a negative or non-finite premium on a purchase', async () => {
        const service = build({ priceEur: 50 });
        await expect(service.calculateCart(cart('buying', -1))).rejects.toThrow(
            'Please enter a valid premium.',
        );
        await expect(
            service.calculateCart(cart('buying', Number.NaN)),
        ).rejects.toThrow('Please enter a valid premium.');
    });

    it('rejects a buyback discount of 100% or more, or below zero', async () => {
        const service = build({ priceEur: 50 });
        await expect(
            service.calculateCart(cart('selling', 100)),
        ).rejects.toThrow('Please enter a valid discount');
        await expect(
            service.calculateCart(cart('selling', -5)),
        ).rejects.toThrow('Please enter a valid discount');
    });

    it('returns an empty cart with zero totals when there are no items', async () => {
        const result = await build({ priceEur: 50 }, []).calculateCart({
            metalType: 'SILVER',
            transactionType: 'buying',
            items: [],
        });
        expect(result.lines).toHaveLength(0);
        expect(result.totalPrice).toBe(0);
        expect(result.averagePerGram).toBe(0);
    });
});
