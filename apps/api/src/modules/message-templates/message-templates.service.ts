import { Injectable, NotFoundException } from '@nestjs/common';
import {
    MessageFormatSchema,
    type MessageTemplate,
    type MessageTemplateInput,
} from '@goldilocks/shared-types';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { AuditLogService } from '../audit-log/audit-log.service';

const ACTION = 'message-template';

interface Row {
    id: number;
    name: string;
    format: string;
    body: string;
    updatedBy: string;
    updatedAt: Date;
}

const toDto = (row: Row): MessageTemplate => ({
    id: row.id,
    name: row.name,
    format: MessageFormatSchema.parse(row.format),
    body: row.body,
    updatedBy: row.updatedBy,
    updatedAt: row.updatedAt.toISOString(),
});

/** What the audit log keeps of a replaced or deleted template, enough to type it back in. */
const previous = (row: Row) =>
    JSON.stringify({ name: row.name, format: row.format, body: row.body });

@Injectable()
export class MessageTemplatesService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly audit: AuditLogService,
    ) {}

    async list(): Promise<MessageTemplate[]> {
        const rows = await this.prisma.messageTemplate.findMany({
            orderBy: [{ name: 'asc' }, { id: 'asc' }],
        });
        return rows.map(toDto);
    }

    async create(
        input: MessageTemplateInput,
        actor: string,
    ): Promise<MessageTemplate> {
        const row = await this.prisma.$transaction(async (tx) => {
            const created = await tx.messageTemplate.create({
                data: { ...input, updatedBy: actor },
            });
            await this.audit.record(
                actor,
                ACTION,
                `created #${created.id} ${created.name}`,
                tx,
            );
            return created;
        });
        return toDto(row);
    }

    async update(
        id: number,
        input: MessageTemplateInput,
        actor: string,
    ): Promise<MessageTemplate> {
        const row = await this.prisma.$transaction(async (tx) => {
            const existing = await tx.messageTemplate.findUnique({
                where: { id },
            });
            if (!existing) throw new NotFoundException('Template not found');
            const updated = await tx.messageTemplate.update({
                where: { id },
                data: { ...input, updatedBy: actor },
            });
            await this.audit.record(
                actor,
                ACTION,
                `changed #${id}, was ${previous(existing)}`,
                tx,
            );
            return updated;
        });
        return toDto(row);
    }

    async remove(id: number, actor: string): Promise<void> {
        await this.prisma.$transaction(async (tx) => {
            const existing = await tx.messageTemplate.findUnique({
                where: { id },
            });
            if (!existing) throw new NotFoundException('Template not found');
            await tx.messageTemplate.delete({ where: { id } });
            await this.audit.record(
                actor,
                ACTION,
                `deleted #${id}, was ${previous(existing)}`,
                tx,
            );
        });
    }
}
