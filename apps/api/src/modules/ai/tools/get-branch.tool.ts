import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import type { AiTool } from './ai-tool.port';

const schema = z.object({
    query: z
        .string()
        .trim()
        .min(1)
        .max(80)
        .describe(
            'The branch name or region, in the customer\'s words, e.g. "Dublin", "Blanchardstown", "Cork", "IE".',
        ),
});

const NOT_ON_RECORD = 'not on record';

/**
 * Branch contact details, read from the branches table and nothing else. A
 * field nobody has filled in comes back as null, never a guess.
 */
@Injectable()
export class GetBranchTool implements AiTool<z.infer<typeof schema>> {
    readonly name = 'getBranch';
    readonly description =
        'Looks up a branch by name or region (e.g. "Dublin", "Blanchardstown", "Cork"): returns its name, address, region, phone and opening hours as held in the database. A field that is null is not on record: say so, never invent an address, phone number or opening hours.';
    readonly schema = schema;

    constructor(private readonly prisma: PrismaService) {}

    async run(args: z.infer<typeof schema>): Promise<unknown> {
        const needle = args.query.toLowerCase();
        const rows = await this.prisma.branch.findMany({
            orderBy: { name: 'asc' },
        });
        const matches = rows.filter(
            (b) =>
                b.name.toLowerCase().includes(needle) ||
                needle.includes(b.name.toLowerCase()) ||
                b.region.toLowerCase() === needle,
        );

        if (matches.length === 0) {
            return {
                matchCount: 0,
                note: 'No branch matches that. Do not guess branch details: tell the staff member and ask which branch the customer means.',
            };
        }

        return {
            matchCount: matches.length,
            ...(matches.length > 1
                ? {
                      note: 'Several branches fit. List the relevant ones, or ask which the customer means.',
                  }
                : {}),
            branches: matches.map((b) => ({
                name: b.name,
                address: b.address,
                region: b.region,
                phone: b.phone,
                openingHours: b.openingHours,
                email: b.email,
                whatsapp: b.whatsapp,
                ...(b.address &&
                b.phone &&
                b.openingHours &&
                b.email &&
                b.whatsapp
                    ? {}
                    : {
                          note: `Any field that is null is ${NOT_ON_RECORD}; say so.`,
                      }),
            })),
        };
    }
}
