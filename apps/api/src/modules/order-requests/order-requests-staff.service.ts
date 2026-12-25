import { Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
    ORDER_REQUEST_LIST_LIMIT,
    StaffOrderRequestSchema,
    type StaffOrderRequest,
    type StaffOrderRequestList,
    type UpdateOrderRequest,
} from '@goldilocks/shared-types';
import type { OrderRequest } from '../../../prisma/generated/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { AuditLogService } from '../audit-log/audit-log.service';

const toStaffView = (row: OrderRequest): StaffOrderRequest =>
    StaffOrderRequestSchema.parse({
        ...row,
        indicativeTotal: Number(row.indicativeTotal),
        spotAsOf: row.spotAsOf.toISOString(),
        createdAt: row.createdAt.toISOString(),
        updatedAt: row.updatedAt?.toISOString() ?? null,
    });

@Injectable()
export class OrderRequestsStaffService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly audit: AuditLogService,
        private readonly config: ConfigService,
    ) {}

    async list(): Promise<StaffOrderRequestList> {
        const rows = await this.prisma.orderRequest.findMany({
            orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
            take: ORDER_REQUEST_LIST_LIMIT,
        });
        return {
            // Read only: the same setting the public route checks before it saves anything.
            savingEnabled:
                this.config.get<string>('ORDER_REQUESTS_ENABLED') === 'true',
            requests: rows.map(toStaffView),
        };
    }

    /** The audit entry names the reference and what changed, never the customer or the note's text. */
    async update(
        id: number,
        change: UpdateOrderRequest,
        actor: string,
    ): Promise<StaffOrderRequest> {
        return this.prisma.$transaction(async (tx) => {
            const current = await tx.orderRequest.findUnique({ where: { id } });
            if (!current)
                throw new NotFoundException('Order request not found.');

            const changes: string[] = [];
            if (change.status && change.status !== current.status)
                changes.push(`status ${current.status} to ${change.status}`);
            if (
                change.staffNote !== undefined &&
                change.staffNote !== current.staffNote
            )
                changes.push('staff note changed');
            if (changes.length === 0) return toStaffView(current);

            const row = await tx.orderRequest.update({
                where: { id },
                data: {
                    status: change.status,
                    staffNote: change.staffNote,
                    updatedAt: new Date(),
                    updatedBy: actor,
                },
            });
            await this.audit.record(
                actor,
                'order-request.update',
                `${row.reference}: ${changes.join(', ')}`,
                tx,
            );
            return toStaffView(row);
        });
    }
}
