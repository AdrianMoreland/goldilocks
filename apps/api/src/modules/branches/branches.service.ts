import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { AuditLogService } from '../audit-log/audit-log.service';
import type {
    Branch,
    CreateBranchRequest,
    UpdateBranchRequest,
} from '@goldilocks/shared-types';

@Injectable()
export class BranchesService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly audit: AuditLogService,
    ) {}

    async getAll(): Promise<Branch[]> {
        const rows = await this.prisma.branch.findMany({
            orderBy: { createdAt: 'desc' },
        });
        return rows.map((row) => ({
            id: row.id,
            name: row.name,
            address: row.address,
            phone: row.phone,
            openingHours: row.openingHours,
            email: row.email,
            whatsapp: row.whatsapp,
            region: row.region,
            currency: row.currency,
            createdAt: row.createdAt.toISOString(),
        }));
    }

    async create(
        dto: CreateBranchRequest,
        actorEmail: string,
    ): Promise<Branch> {
        // The branch and its audit entry commit together: no branch exists without its entry.
        const row = await this.prisma.$transaction(async (tx) => {
            const created = await tx.branch.create({
                data: {
                    name: dto.name,
                    address: dto.address,
                    phone: dto.phone,
                    openingHours: dto.openingHours,
                    email: dto.email,
                    whatsapp: dto.whatsapp,
                    region: dto.region,
                    currency: dto.currency,
                },
            });
            await this.audit.record(
                actorEmail,
                'branch-create',
                `${created.name} (${created.region}, ${created.currency})`,
                tx,
            );
            return created;
        });

        return {
            id: row.id,
            name: row.name,
            address: row.address,
            phone: row.phone,
            openingHours: row.openingHours,
            email: row.email,
            whatsapp: row.whatsapp,
            region: row.region,
            currency: row.currency,
            createdAt: row.createdAt.toISOString(),
        };
    }

    async update(
        id: number,
        dto: UpdateBranchRequest,
        actorEmail: string,
    ): Promise<Branch> {
        // Only the fields the caller sent change; null clears a nullable field.
        const data = {
            ...(dto.name !== undefined && { name: dto.name }),
            ...(dto.address !== undefined && { address: dto.address }),
            ...(dto.phone !== undefined && { phone: dto.phone }),
            ...(dto.openingHours !== undefined && {
                openingHours: dto.openingHours,
            }),
            ...(dto.email !== undefined && { email: dto.email }),
            ...(dto.whatsapp !== undefined && { whatsapp: dto.whatsapp }),
            ...(dto.region !== undefined && { region: dto.region }),
        };

        const row = await this.prisma.$transaction(async (tx) => {
            const existing = await tx.branch.findUnique({ where: { id } });
            if (!existing) {
                throw new NotFoundException(`Branch ${id} not found.`);
            }
            const updated = await tx.branch.update({ where: { id }, data });
            await this.audit.record(
                actorEmail,
                'branch-update',
                `${updated.name}: ${Object.keys(data).join(', ') || 'no changes'}`,
                tx,
            );
            return updated;
        });

        return {
            id: row.id,
            name: row.name,
            address: row.address,
            phone: row.phone,
            openingHours: row.openingHours,
            email: row.email,
            whatsapp: row.whatsapp,
            region: row.region,
            currency: row.currency,
            createdAt: row.createdAt.toISOString(),
        };
    }
}
