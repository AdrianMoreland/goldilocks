import { INestApplication } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { ThrottlerModule } from '@nestjs/throttler';
import type { Server } from 'node:http';
import request from 'supertest';
import {
    calculateProductPrice,
    publicCatalogSchema,
    type RawProduct,
    type SpotPrice,
} from '@goldilocks/shared-types';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { UserThrottlerGuard } from '../../common/guards/user-throttler.guard';
import { AuthService } from '../auth/auth.service';
import { LiveStockService } from '../live-stock/live-stock.service';
import { IntradaySpotService } from '../market-data/intraday-spot.service';
import { MarketDataService } from '../market-data/market-data.service';
import { RedisService } from '../../infrastructure/redis/redis.service';
import { ProductsService } from '../products/products.service';
import { PublicCatalogBuilder } from './public-catalog.builder';
import { PublicCatalogController } from './public-catalog.controller';
import { PublicCatalogService } from './public-catalog.service';
import { PublicCatalogStore } from './public-catalog.store';

// A fixed weekday: on a weekend the spot market is closed and an old price reads as the
// closing price, not stale, so a real clock makes the staleness tests fail every weekend.
const NOW = new Date('2026-12-02T12:00:00Z');
const iso = NOW.toISOString();

const raw: RawProduct = {
    id: 7,
    sku: 'AU-PAMP-1OZ BAR',
    name: 'PAMP Fortuna 1oz Gold Bar',
    metalType: 'GOLD',
    weight: 31.1,
    description: 'secret note',
    spreadSell: 0.03,
    spreadBuy: -0.02,
    vatRate: 0.23,
    stock: 4,
    isActive: true,
    category: null,
    createdAt: iso,
    updatedAt: iso,
};

const spotMap = { GOLD: 3000, SILVER: 30, PLATINUM: 1000, PALLADIUM: 900 };

function spots(extra: Partial<SpotPrice> = {}): SpotPrice[] {
    return (['GOLD', 'SILVER', 'PLATINUM', 'PALLADIUM'] as const).map((m) => ({
        id: m,
        metalType: m,
        priceEur: spotMap[m] + 0.004,
        priceGbp: 1,
        previousClose: 1,
        change: 1,
        changePercent: 1.25,
        source: 's',
        timestamp: iso,
        createdAt: iso,
        ...extra,
    }));
}

describe('GET /public/catalog', () => {
    let app: INestApplication;
    const marketData = { getPublicQuote: jest.fn(), refresh: jest.fn() };
    const redis = {
        get: jest.fn().mockResolvedValue(null),
        set: jest.fn().mockResolvedValue(undefined),
        increment: jest.fn(),
    };
    const products = { getRawProducts: jest.fn().mockResolvedValue([raw]) };
    const liveStock = { productLevels: jest.fn().mockResolvedValue([]) };
    const intraday = { lastDay: jest.fn().mockResolvedValue(new Map()) };

    function quote(overrides: Record<string, unknown> = {}) {
        return {
            products: [calculateProductPrice(raw, spotMap)],
            spots: spots(),
            snapshotAt: iso,
            lastFetchAt: iso,
            degradedMetals: [],
            hasFallback: false,
            ...overrides,
        };
    }

    beforeAll(async () => {
        jest.useFakeTimers({
            now: NOW,
            advanceTimers: true,
            doNotFake: ['nextTick', 'queueMicrotask', 'setImmediate'],
        });
        const moduleRef = await Test.createTestingModule({
            imports: [
                ThrottlerModule.forRoot({
                    throttlers: [{ ttl: 60_000, limit: 1000 }],
                }),
            ],
            controllers: [PublicCatalogController],
            providers: [
                { provide: APP_GUARD, useClass: JwtAuthGuard },
                { provide: APP_GUARD, useClass: UserThrottlerGuard },
                {
                    provide: AuthService,
                    useValue: { validateToken: jest.fn() },
                },
                { provide: MarketDataService, useValue: marketData },
                { provide: LiveStockService, useValue: liveStock },
                { provide: ProductsService, useValue: products },
                { provide: IntradaySpotService, useValue: intraday },
                // No cache hit: every request builds from the source.
                { provide: RedisService, useValue: redis },
                PublicCatalogBuilder,
                PublicCatalogStore,
                PublicCatalogService,
            ],
        }).compile();
        app = moduleRef.createNestApplication();
        await app.init();
    });

    afterAll(async () => {
        await app.close();
        jest.useRealTimers();
    });

    const get = () =>
        request(app.getHttpServer() as Server).get('/public/catalog');

    it('publishes the shop text, and never the admin description', async () => {
        marketData.getPublicQuote.mockResolvedValue(quote());
        products.getRawProducts.mockResolvedValueOnce([
            { ...raw, shopDescription: 'Struck by PAMP.' },
        ]);
        const res = await get().expect(200);
        const body = publicCatalogSchema.parse(res.body);

        expect(body.products[0].shopDescription).toBe('Struck by PAMP.');
        expect(JSON.stringify(res.body)).not.toContain('secret note');
    });

    it('needs no auth and returns only public fields', async () => {
        marketData.getPublicQuote.mockResolvedValue(quote());
        const res = await get().expect(200);
        const body = publicCatalogSchema.parse(res.body);

        expect(Object.keys(body.products[0]).sort()).toEqual(
            [
                'availability',
                'branches',
                'category',
                'lowStock',
                'id',
                'metal',
                'mint',
                'name',
                'pricePerGram',
                'sellPrice',
                'sku',
                'slug',
                'weightGrams',
            ].sort(),
        );
        expect(body.products[0]).toMatchObject({
            slug: 'au-pamp-1oz-bar',
            category: 'BAR',
            mint: 'PAMP',
            availability: 'in-stock',
        });
        expect(body.spot[0]).toEqual({
            metal: 'GOLD',
            eurPerOz: 3000,
            changePct: 1.25,
            history24h: [],
        });
        expect(res.headers['cache-control']).toBe(
            'public, max-age=15, s-maxage=45, stale-while-revalidate=60',
        );
        expect(JSON.stringify(res.body)).not.toMatch(
            /spread|priceBuy|"stock"|secret/,
        );
    });

    it('sends a weak ETag and answers 304 to a matching If-None-Match', async () => {
        marketData.getPublicQuote.mockResolvedValue(quote());
        const first = await get();
        const etag = first.headers['etag'];
        expect(etag).toMatch(/^W\//);
        const second = await get().set('If-None-Match', etag);
        expect(second.status).toBe(304);
        expect(second.text).toBe('');
        expect(second.headers['cache-control']).toContain('s-maxage=45');
    });

    it('sellPrice equals calculateProductPrice().priceSell', async () => {
        marketData.getPublicQuote.mockResolvedValue(quote());
        const res = await get().expect(200);
        const expected = calculateProductPrice(raw, spotMap).priceSell;
        const body = publicCatalogSchema.parse(res.body);
        expect(body.stale).toBe(false);
        expect(body.products[0].sellPrice).toBe(expected);
        expect(body.products[0].pricePerGram).toBe(
            Math.round((expected / 31.1 + Number.EPSILON) * 100) / 100,
        );
    });

    it('keeps the last prices and flags stale when the feed is degraded', async () => {
        marketData.getPublicQuote.mockResolvedValue(
            quote({ degradedMetals: ['GOLD'] }),
        );
        const body = publicCatalogSchema.parse((await get().expect(200)).body);
        expect(body.stale).toBe(true);
        expect(body.products[0].sellPrice).not.toBeNull();
        expect(body.products[0].pricePerGram).not.toBeNull();
    });

    it('keeps the last prices and flags stale when the last fetch is old', async () => {
        const old = new Date(NOW.getTime() - 3 * 3600_000).toISOString();
        marketData.getPublicQuote.mockResolvedValue(
            quote({ snapshotAt: old, lastFetchAt: old }),
        );
        const body = publicCatalogSchema.parse((await get().expect(200)).body);
        expect(body.stale).toBe(true);
        expect(body.products[0].sellPrice).not.toBeNull();
    });

    it('excludes inactive products', async () => {
        const hidden = calculateProductPrice(
            { ...raw, id: 8, sku: 'HIDDEN', isActive: false },
            spotMap,
        );
        marketData.getPublicQuote.mockResolvedValue(
            quote({ products: [calculateProductPrice(raw, spotMap), hidden] }),
        );
        const body = publicCatalogSchema.parse((await get().expect(200)).body);
        expect(body.products.map((p) => p.id)).toEqual([7]);
    });

    it('names the public branches holding stock, never counts, and flags low stock', async () => {
        marketData.getPublicQuote.mockResolvedValue(quote());
        liveStock.productLevels.mockResolvedValueOnce([
            {
                productId: 7,
                total: 3,
                state: 'LOW',
                branches: [
                    { code: 'CO', name: 'Cork', qty: 2 },
                    { code: 'DU', name: 'Dublin', qty: 1 },
                    { code: 'BC', name: 'Barcelona', qty: 9 },
                ],
            },
        ]);
        const res = await get().expect(200);
        expect(res.body.products[0]).toMatchObject({
            availability: 'in-stock',
            branches: ['DU', 'CO'],
            lowStock: true,
        });
        expect(JSON.stringify(res.body)).not.toMatch(/"qty"|Barcelona|"total"/);
    });

    it('is a supplier order when the matched lines hold nothing in public branches', async () => {
        marketData.getPublicQuote.mockResolvedValue(quote());
        liveStock.productLevels.mockResolvedValueOnce([
            { productId: 7, total: 0, state: 'OUT', branches: [] },
        ]);
        const res = await get().expect(200);
        expect(res.body.products[0]).toMatchObject({
            availability: 'supplier-order',
            branches: [],
            lowStock: false,
        });
    });

    it('sends 24 hours of spot history, thinned to 25 points, and none while stale', async () => {
        marketData.getPublicQuote.mockResolvedValue(quote());
        intraday.lastDay.mockResolvedValueOnce(
            new Map([['GOLD', Array.from({ length: 60 }, (_, i) => 3000 + i)]]),
        );
        const live = await get().expect(200);
        expect(live.body.spot[0].history24h).toHaveLength(25);
        expect(live.body.spot[0].history24h[0]).toBe(3000);
        expect(live.body.spot[0].history24h[24]).toBe(3059);

        marketData.getPublicQuote.mockResolvedValue(
            quote({ degradedMetals: ['GOLD'] }),
        );
        intraday.lastDay.mockResolvedValueOnce(new Map([['GOLD', [1, 2, 3]]]));
        const stale = await get().expect(200);
        expect(stale.body.spot[0].history24h).toEqual([]);
    });

    it('shares one build between concurrent requests', async () => {
        marketData.getPublicQuote.mockClear();
        let release: (v: unknown) => void = () => undefined;
        marketData.getPublicQuote.mockImplementationOnce(
            () => new Promise((resolve) => (release = () => resolve(quote()))),
        );
        const service = app.get(PublicCatalogService);
        const a = service.getCatalog();
        const b = service.getCatalog();
        expect(a).toBe(b);
        await new Promise((r) => setImmediate(r));
        release(undefined);
        await Promise.all([a, b]);
        expect(marketData.getPublicQuote).toHaveBeenCalledTimes(1);
    });

    describe('POST /public/catalog/refresh', () => {
        const old = new Date(NOW.getTime() - 60 * 60 * 1000).toISOString();
        const post = () =>
            request(app.getHttpServer() as Server).post(
                '/public/catalog/refresh',
            );

        beforeEach(() => {
            marketData.refresh.mockReset().mockResolvedValue({});
            redis.increment.mockReset();
            marketData.getPublicQuote.mockReset();
        });

        it('spends nothing when prices are fresh', async () => {
            marketData.getPublicQuote.mockResolvedValue(quote());
            const body = publicCatalogSchema.parse(
                (await post().expect(200)).body,
            );
            expect(body.stale).toBe(false);
            expect(redis.increment).not.toHaveBeenCalled();
            expect(marketData.refresh).not.toHaveBeenCalled();
        });

        it('fetches live prices once when stale and the cooldown is free', async () => {
            marketData.getPublicQuote
                .mockResolvedValueOnce(
                    quote({ snapshotAt: old, lastFetchAt: old }),
                )
                .mockResolvedValue(quote());
            redis.increment.mockResolvedValue(1);
            const body = publicCatalogSchema.parse(
                (await post().expect(200)).body,
            );
            expect(marketData.refresh).toHaveBeenCalledTimes(1);
            expect(body.stale).toBe(false);
            expect(body.products[0].sellPrice).not.toBeNull();
        });

        it('does not fetch inside the cooldown or without Redis', async () => {
            marketData.getPublicQuote.mockResolvedValue(
                quote({ snapshotAt: old, lastFetchAt: old }),
            );
            redis.increment
                .mockResolvedValueOnce(2)
                .mockResolvedValueOnce(null);
            // Called on the service: the route's own limit (3 a minute) is already spent by the tests above.
            const service = app.get(PublicCatalogService);
            const first = await service.refresh();
            const second = await service.refresh();
            expect(first.stale && second.stale).toBe(true);
            expect(redis.increment).toHaveBeenCalledTimes(2);
            expect(marketData.refresh).not.toHaveBeenCalled();
        });
    });
});
