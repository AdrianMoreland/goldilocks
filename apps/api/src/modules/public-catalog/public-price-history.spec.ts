import { INestApplication } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { ThrottlerModule } from '@nestjs/throttler';
import type { Server } from 'node:http';
import request from 'supertest';
import { publicPriceHistorySchema } from '@goldilocks/shared-types';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { UserThrottlerGuard } from '../../common/guards/user-throttler.guard';
import { AuthService } from '../auth/auth.service';
import { HistoricSpotService } from '../metals/historic-spot.service';
import { PublicPriceHistoryController } from './public-price-history.controller';
import { PublicPriceHistoryService } from './public-price-history.service';

const row = (metalType: string, day: string, priceEur: number) => ({
    metalType,
    priceEur,
    priceGbp: 1,
    timestamp: `${day}T00:00:00.000Z`,
});

describe('GET /public/price-history', () => {
    let app: INestApplication;
    const historic = { getHistoricSpots: jest.fn() };

    beforeAll(async () => {
        const moduleRef = await Test.createTestingModule({
            imports: [
                ThrottlerModule.forRoot({
                    throttlers: [{ ttl: 60_000, limit: 1000 }],
                }),
            ],
            controllers: [PublicPriceHistoryController],
            providers: [
                { provide: APP_GUARD, useClass: JwtAuthGuard },
                { provide: APP_GUARD, useClass: UserThrottlerGuard },
                {
                    provide: AuthService,
                    useValue: { validateToken: jest.fn() },
                },
                { provide: HistoricSpotService, useValue: historic },
                PublicPriceHistoryService,
            ],
        }).compile();
        app = moduleRef.createNestApplication();
        await app.init();
        historic.getHistoricSpots.mockResolvedValue([
            row('GOLD', '2026-12-01', 3000.004999),
            row('SILVER', '2026-12-01', 30),
            row('GOLD', '2026-12-02', 3010.5),
            row('GOLD', '2026-12-03', 0),
        ]);
    });

    afterAll(async () => {
        await app.close();
    });

    const get = (query: string) =>
        request(app.getHttpServer() as Server).get(
            `/public/price-history${query}`,
        );

    it('needs no login and returns only the date and close of one metal', async () => {
        const res = await get('?metal=GOLD').expect(200);
        expect(publicPriceHistorySchema.parse(res.body)).toBeTruthy();
        expect(res.body).toEqual({
            metal: 'GOLD',
            points: [
                { date: '2026-12-01', eurPerOz: 3000 },
                { date: '2026-12-02', eurPerOz: 3010.5 },
            ],
        });
        expect(res.headers['cache-control']).toContain('max-age=900');
    });

    it('refuses a missing or unknown metal', async () => {
        await get('').expect(400);
        await get('?metal=COPPER').expect(400);
    });

    it('is rate limited', async () => {
        const statuses: number[] = [];
        for (let i = 0; i < 31; i++)
            statuses.push((await get('?metal=SILVER')).status);
        expect(statuses).toContain(429);
    });
});
