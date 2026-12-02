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
import { MarketDataService } from '../market-data/market-data.service';
import { RedisService } from '../../infrastructure/redis/redis.service';
import { PublicCatalogBuilder } from './public-catalog.builder';
import { PublicCatalogController } from './public-catalog.controller';
import { PublicCatalogService } from './public-catalog.service';
import { PublicCatalogStore } from './public-catalog.store';

const NOW = new Date();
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
    const marketData = { getPublicQuote: jest.fn() };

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
                // No cache hit: every request builds from the source.
                {
                    provide: RedisService,
                    useValue: {
                        get: jest.fn().mockResolvedValue(null),
                        set: jest.fn().mockResolvedValue(undefined),
                    },
                },
                PublicCatalogBuilder,
                PublicCatalogStore,
                PublicCatalogService,
            ],
        }).compile();
        app = moduleRef.createNestApplication();
        await app.init();
    });

    afterAll(() => app.close());

    const get = () =>
        request(app.getHttpServer() as Server).get('/public/catalog');

    it('needs no auth and returns only public fields', async () => {
        marketData.getPublicQuote.mockResolvedValue(quote());
        const res = await get().expect(200);
        const body = publicCatalogSchema.parse(res.body);

        expect(Object.keys(body.products[0]).sort()).toEqual(
            [
                'availability',
                'category',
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
        });
        expect(res.headers['cache-control']).toBe('public, max-age=15');
        expect(JSON.stringify(res.body)).not.toMatch(
            /spread|priceBuy|"stock"|secret/,
        );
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

    it('nulls prices and flags stale when the feed is degraded', async () => {
        marketData.getPublicQuote.mockResolvedValue(
            quote({ degradedMetals: ['GOLD'] }),
        );
        const body = publicCatalogSchema.parse((await get().expect(200)).body);
        expect(body.stale).toBe(true);
        expect(body.products[0].sellPrice).toBeNull();
        expect(body.products[0].pricePerGram).toBeNull();
    });

    it('nulls prices when the last fetch is old', async () => {
        const old = new Date(NOW.getTime() - 3 * 3600_000).toISOString();
        marketData.getPublicQuote.mockResolvedValue(
            quote({ snapshotAt: old, lastFetchAt: old }),
        );
        const body = publicCatalogSchema.parse((await get().expect(200)).body);
        expect(body.stale).toBe(true);
        expect(body.products[0].sellPrice).toBeNull();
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
});
