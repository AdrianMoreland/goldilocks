import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APP_GUARD, APP_PIPE } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { ThrottlerModule } from '@nestjs/throttler';
import type { Server } from 'node:http';
import request from 'supertest';
import { ZodValidationPipe } from 'nestjs-zod';
import { UserThrottlerGuard } from '../../common/guards/user-throttler.guard';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { PublicCatalogService } from '../public-catalog/public-catalog.service';
import {
    ORDER_REQUEST_LIMIT,
    OrderRequestsController,
} from './order-requests.controller';
import { OrderRequestsService } from './order-requests.service';

const body = {
    reference: 'MG-261224-ABCD',
    name: 'Test Person',
    email: 'test@example.com',
    phone: '+353 1 234 5678',
    branch: 'DU' as const,
    notes: '',
    paymentMethod: 'cash' as const,
    paymentAck: true as const,
    terms: true as const,
    lines: [{ productId: 1, quantity: 3 }],
};

const catalogue = {
    asOf: '2026-12-24T10:00:00.000Z',
    stale: false,
    products: [
        { id: 1, name: 'Bar', availability: 'in-stock', sellPrice: 100.1 },
        { id: 2, name: 'Unpriced', availability: 'in-stock', sellPrice: null },
    ],
};

function setup(setting: string | undefined) {
    const prisma = { orderRequest: { create: jest.fn() } };
    const catalog = { refresh: jest.fn().mockResolvedValue(catalogue) };
    const config = { get: jest.fn().mockReturnValue(setting) };
    const service = new OrderRequestsService(
        prisma as unknown as PrismaService,
        catalog as unknown as PublicCatalogService,
        config as unknown as ConfigService,
    );
    return { service, prisma, catalog };
}

describe('OrderRequestsService', () => {
    it.each([undefined, '', 'false', '1', 'TRUE'])(
        'stores nothing and says so when the setting is %p',
        async (setting) => {
            const { service, prisma, catalog } = setup(setting);
            await expect(service.create(body)).resolves.toEqual({
                stored: false,
                reference: null,
                indicativeTotal: null,
            });
            expect(prisma.orderRequest.create).not.toHaveBeenCalled();
            expect(catalog.refresh).not.toHaveBeenCalled();
        },
    );

    it('prices the lines itself and stores only the named fields', async () => {
        const { service, prisma } = setup('true');
        await expect(service.create(body)).resolves.toEqual({
            stored: true,
            reference: body.reference,
            indicativeTotal: 300.3,
        });
        expect(prisma.orderRequest.create).toHaveBeenCalledWith({
            data: {
                reference: body.reference,
                name: body.name,
                email: body.email,
                phone: body.phone,
                branch: 'DU',
                notes: '',
                paymentMethod: 'cash',
                lines: [
                    {
                        productId: 1,
                        name: 'Bar',
                        quantity: 3,
                        unitPrice: 100.1,
                        lineTotal: 300.3,
                    },
                ],
                indicativeTotal: 300.3,
                spotAsOf: new Date(catalogue.asOf),
                pricesStale: false,
            },
        });
    });

    it('refuses a request while prices are still delayed after the refresh', async () => {
        const { service, prisma, catalog } = setup('true');
        catalog.refresh.mockResolvedValue({ ...catalogue, stale: true });
        await expect(service.create(body)).rejects.toThrow(
            'Prices are delayed',
        );
        expect(prisma.orderRequest.create).not.toHaveBeenCalled();
    });

    it.each([2, 99])(
        'refuses product %p, which has no price or is not sold',
        async (productId) => {
            const { service, prisma } = setup('true');
            await expect(
                service.create({
                    ...body,
                    lines: [{ productId, quantity: 1 }],
                }),
            ).rejects.toThrow('cannot be ordered');
            expect(prisma.orderRequest.create).not.toHaveBeenCalled();
        },
    );
});

describe('POST /public/order-requests', () => {
    let app: INestApplication;

    beforeAll(async () => {
        const moduleRef = await Test.createTestingModule({
            imports: [
                ThrottlerModule.forRoot({
                    throttlers: [{ ttl: 60_000, limit: 300 }],
                }),
            ],
            controllers: [OrderRequestsController],
            providers: [
                { provide: OrderRequestsService, useValue: setup('').service },
                { provide: APP_GUARD, useClass: UserThrottlerGuard },
                { provide: APP_PIPE, useClass: ZodValidationPipe },
            ],
        }).compile();
        app = moduleRef.createNestApplication();
        await app.init();
    });

    afterAll(async () => {
        await app.close();
    });

    const post = (payload: object) =>
        request(app.getHttpServer() as Server)
            .post('/public/order-requests')
            .send(payload);

    it('validates the body, then limits how often one address may call', async () => {
        await post({ ...body, terms: false }).expect(400);
        for (let i = 1; i < ORDER_REQUEST_LIMIT; i++)
            await post(body).expect(200);
        await post(body).expect(429);
    });
});
