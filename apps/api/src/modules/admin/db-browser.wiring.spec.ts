import type { Type } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { RedisService } from '../../infrastructure/redis/redis.service';
import { AuditLogService } from '../audit-log/audit-log.service';
import { HistoricSpotCacheStore } from '../metals/historic-spot-cache.store';
import { AdminModule } from './admin.module';
import { DbBrowserService } from './db-browser.service';
import { DbColumnsService } from './db-columns.service';
import { DbRowWriterService } from './db-row-writer.service';

// The other specs hand the services their dependencies by hand; this one lets Nest do it.
describe('database console wiring', () => {
    const services = [DbBrowserService, DbColumnsService, DbRowWriterService];

    it('is registered in AdminModule and resolves', async () => {
        const registered = Reflect.getMetadata(
            'providers',
            AdminModule,
        ) as Type[];
        expect(registered).toEqual(expect.arrayContaining(services));

        const moduleRef = await Test.createTestingModule({
            providers: [
                ...services,
                { provide: PrismaService, useValue: {} },
                { provide: RedisService, useValue: {} },
                { provide: AuditLogService, useValue: {} },
                { provide: HistoricSpotCacheStore, useValue: {} },
            ],
        }).compile();

        for (const service of services) {
            expect(moduleRef.get(service)).toBeInstanceOf(service);
        }
        await moduleRef.close();
    });
});
