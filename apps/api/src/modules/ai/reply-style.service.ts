import { Injectable } from '@nestjs/common';
import {
    REPLY_STYLE_SETTING_KEY,
    ReplyStyleSchema,
    type ReplyStyle,
    type ReplyStyleResponse,
} from '@goldilocks/shared-types';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { AuditLogService } from '../audit-log/audit-log.service';

/** The company's reply voice is one private row of company_settings; a missing or unreadable row means no style. */
@Injectable()
export class ReplyStyleService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly audit: AuditLogService,
    ) {}

    /** The style the drafts use, or null when none is saved. */
    async load(): Promise<ReplyStyle | null> {
        const row = await this.prisma.companySetting.findUnique({
            where: { key: REPLY_STYLE_SETTING_KEY },
            select: { value: true },
        });
        const parsed = ReplyStyleSchema.safeParse(row?.value);
        return parsed.success ? parsed.data : null;
    }

    /** What the admin editor shows. */
    async get(): Promise<ReplyStyleResponse> {
        const row = await this.prisma.companySetting.findUnique({
            where: { key: REPLY_STYLE_SETTING_KEY },
        });
        const parsed = ReplyStyleSchema.safeParse(row?.value);
        return {
            guide: parsed.success ? parsed.data.guide : '',
            examples: parsed.success ? parsed.data.examples : '',
            updatedAt: row ? row.updatedAt.toISOString() : null,
            updatedBy: row?.updatedBy ?? null,
        };
    }

    async save(style: ReplyStyle, actor: string): Promise<ReplyStyleResponse> {
        await this.prisma.$transaction(async (tx) => {
            await tx.companySetting.upsert({
                where: { key: REPLY_STYLE_SETTING_KEY },
                create: {
                    key: REPLY_STYLE_SETTING_KEY,
                    value: style,
                    updatedBy: actor,
                },
                update: { value: style, updatedBy: actor },
            });
            // Only sizes: the text itself stays out of the audit trail.
            await this.audit.record(
                actor,
                'settings',
                `assistant reply style saved (${style.guide.length} + ${style.examples.length} characters)`,
                tx,
            );
        });
        return this.get();
    }
}
