import { Injectable } from '@nestjs/common';
import {
    DEFAULT_HELD_CUTOFF,
    HELD_CUTOFF_SETTING_KEY,
    HeldCutoffSchema,
    type HeldCutoff,
} from '@goldilocks/shared-types';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { AuditLogService } from '../audit-log/audit-log.service';

/** The held cut-off is one row of company_settings; a missing or unreadable row means the default date. */
@Injectable()
export class HeldCutoffService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly audit: AuditLogService,
    ) {}

    async get(): Promise<HeldCutoff> {
        const row = await this.prisma.companySetting.findUnique({
            where: { key: HELD_CUTOFF_SETTING_KEY },
            select: { value: true },
        });
        const parsed = HeldCutoffSchema.safeParse(row?.value);
        return parsed.success ? parsed.data : { date: DEFAULT_HELD_CUTOFF };
    }

    async save(cutoff: HeldCutoff, actor: string): Promise<HeldCutoff> {
        await this.prisma.$transaction(async (tx) => {
            await tx.companySetting.upsert({
                where: { key: HELD_CUTOFF_SETTING_KEY },
                create: {
                    key: HELD_CUTOFF_SETTING_KEY,
                    value: cutoff,
                    updatedBy: actor,
                },
                update: { value: cutoff, updatedBy: actor },
            });
            await this.audit.record(
                actor,
                'settings',
                `analytics held cut-off set to ${cutoff.date}`,
                tx,
            );
        });
        return cutoff;
    }
}
