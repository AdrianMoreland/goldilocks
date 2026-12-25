import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { Server } from 'node:http';
import request from 'supertest';
import { ZodValidationPipe } from 'nestjs-zod';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { AuditLogService } from '../audit-log/audit-log.service';
import { AdminController } from './admin.controller';
import { AdminOverviewService } from './admin-overview.service';
import { ApiCatalogueService } from './api-catalogue.service';
import { AppLogsService } from './app-logs.service';
import { DbBrowserService } from './db-browser.service';
import { DbRowWriterService } from './db-row-writer.service';

// Stands in for the real JWT check: who is calling comes from a test header. RolesGuard is the real one.
const fakeAuth = {
    canActivate: (context: {
        switchToHttp: () => { getRequest: () => Record<string, unknown> };
    }) => {
        const req = context.switchToHttp().getRequest() as {
            headers: Record<string, string>;
            user?: unknown;
        };
        req.user = {
            email: 'boss@example.com',
            admin: req.headers['x-test-admin'] === 'yes',
        };
        return true;
    },
};

describe('DELETE /admin/db/tables/:table/rows', () => {
    let app: INestApplication;
    const db = {
        insert: jest.fn().mockResolvedValue({ id: 1 }),
        update: jest.fn().mockResolvedValue({ id: 1 }),
        remove: jest.fn().mockResolvedValue(undefined),
    };
    const server = () => app.getHttpServer() as Server;

    beforeAll(async () => {
        const moduleRef = await Test.createTestingModule({
            controllers: [AdminController],
            providers: [
                { provide: DbBrowserService, useValue: {} },
                { provide: DbRowWriterService, useValue: db },
                { provide: AdminOverviewService, useValue: {} },
                { provide: AppLogsService, useValue: {} },
                { provide: AuditLogService, useValue: {} },
                { provide: ApiCatalogueService, useValue: {} },
            ],
        })
            .overrideGuard(JwtAuthGuard)
            .useValue(fakeAuth)
            .compile();
        app = moduleRef.createNestApplication();
        app.useGlobalPipes(new ZodValidationPipe());
        await app.init();
    });

    afterAll(async () => {
        await app.close();
    });

    beforeEach(() => jest.clearAllMocks());

    it('takes the row key from the query string, with no request body', async () => {
        await request(server())
            .delete('/admin/db/tables/products/rows')
            .query({ key: JSON.stringify({ id: 7 }) })
            .set('x-test-admin', 'yes')
            .expect(200, { message: 'Row deleted' });

        expect(db.remove).toHaveBeenCalledWith(
            'products',
            { id: 7 },
            'boss@example.com',
        );
    });

    it('supports a composite key', async () => {
        await request(server())
            .delete(
                '/admin/db/tables/branches/rows?key=%7B%22a%22%3A%22x%22%2C%22b%22%3A2%7D',
            )
            .set('x-test-admin', 'yes')
            .expect(200);

        expect(db.remove).toHaveBeenCalledWith(
            'branches',
            { a: 'x', b: 2 },
            'boss@example.com',
        );
    });

    it('ignores a body: the key is not read from it any more', async () => {
        await request(server())
            .delete('/admin/db/tables/products/rows')
            .set('x-test-admin', 'yes')
            .send({ key: { id: 7 } })
            .expect(400);

        expect(db.remove).not.toHaveBeenCalled();
    });

    it('answers 400 for a missing or malformed key and deletes nothing', async () => {
        await request(server())
            .delete('/admin/db/tables/products/rows')
            .set('x-test-admin', 'yes')
            .expect(400);
        await request(server())
            .delete('/admin/db/tables/products/rows?key=not-json')
            .set('x-test-admin', 'yes')
            .expect(400);

        expect(db.remove).not.toHaveBeenCalled();
    });

    it('sends an insert and an update to the writer, under the signed-in email', async () => {
        await request(server())
            .post('/admin/db/tables/products/rows')
            .set('x-test-admin', 'yes')
            .send({ values: { sku: 'S' } })
            .expect(201, { row: { id: 1 } });
        await request(server())
            .patch('/admin/db/tables/products/rows')
            .set('x-test-admin', 'yes')
            .send({ key: { id: 1 }, values: { sku: 'T' } })
            .expect(200, { row: { id: 1 } });

        expect(db.insert).toHaveBeenCalledWith(
            'products',
            { sku: 'S' },
            'boss@example.com',
        );
        expect(db.update).toHaveBeenCalledWith(
            'products',
            { id: 1 },
            { sku: 'T' },
            'boss@example.com',
        );
    });

    it('is still admin-only', async () => {
        await request(server())
            .delete('/admin/db/tables/products/rows')
            .query({ key: JSON.stringify({ id: 7 }) })
            .expect(403);

        expect(db.remove).not.toHaveBeenCalled();
    });
});
