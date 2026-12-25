import { BadRequestException, Injectable } from '@nestjs/common';
import {
    COLLECTION_CHECK_LABELS,
    collectionStage,
    type CollectionCheck,
    type CollectionCheckItem,
    type SetCollectionCheckRequest,
} from '@goldilocks/shared-types';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { AuditLogService } from '../audit-log/audit-log.service';
import { OrdersService } from './orders.service';

const toCheck = (c: {
    tradeId: number;
    item: string;
    by: string;
    at: Date;
}): CollectionCheck => ({
    tradeId: c.tradeId,
    item: c.item as CollectionCheckItem,
    by: c.by,
    at: c.at.toISOString(),
});

/** The bag-ready ticks. The orders themselves come from OrdersService; nothing here changes them. */
@Injectable()
export class CollectionsService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly audit: AuditLogService,
        private readonly orders: OrdersService,
    ) {}

    async list(): Promise<CollectionCheck[]> {
        const rows = await this.prisma.collectionCheck.findMany({
            where: { trade: { collected: false } },
        });
        return rows.map(toCheck);
    }

    /** Ticks or unticks one check and returns the order's ticks. */
    async set(
        tradeId: number,
        { item, done }: SetCollectionCheckRequest,
        actor: string,
    ): Promise<CollectionCheck[]> {
        const order = await this.orders.get(tradeId);
        if (collectionStage(order) !== 'READY') {
            throw new BadRequestException(
                'Only an order that is ready to collect has a bag checklist',
            );
        }
        await this.prisma.$transaction(async (tx) => {
            if (done) {
                // A second tick keeps the first person's name and time.
                await tx.collectionCheck.upsert({
                    where: { tradeId_item: { tradeId, item } },
                    create: { tradeId, item, by: actor },
                    update: {},
                });
            } else {
                await tx.collectionCheck.deleteMany({
                    where: { tradeId, item },
                });
            }
            await this.audit.record(
                actor,
                'collection-check',
                `${order.reference}: ${COLLECTION_CHECK_LABELS[item]} ${done ? 'ticked' : 'unticked'}`,
                tx,
            );
        });
        const rows = await this.prisma.collectionCheck.findMany({
            where: { tradeId },
        });
        return rows.map(toCheck);
    }
}
