import 'dotenv/config';
import { readFile } from 'node:fs/promises';
import { ConfigService } from '@nestjs/config';
import {
    REPLY_STYLE_SETTING_KEY,
    ReplyStyleSchema,
} from '@goldilocks/shared-types';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service';

/**
 * Loads the private reply style (tone guide and example replies) into
 * company_settings from two files kept outside the repository:
 *
 *   pnpm --filter api ai:style:import -- --guide <path> --examples <path>
 *
 * Prints only character counts, never the text.
 */
function argument(name: string): string {
    const args = process.argv.slice(2);
    const at = args.indexOf(`--${name}`);
    const value = at >= 0 ? args[at + 1] : undefined;
    if (!value || value.startsWith('--')) {
        throw new Error(
            `Missing --${name} <path>. Usage: ai:style:import -- --guide <path> --examples <path>`,
        );
    }
    return value;
}

async function main(): Promise<void> {
    const guide = (await readFile(argument('guide'), 'utf8')).trim();
    const examples = (await readFile(argument('examples'), 'utf8')).trim();
    const style = ReplyStyleSchema.parse({ guide, examples });

    const prisma = new PrismaService(new ConfigService());
    await prisma.$connect();
    try {
        await prisma.companySetting.upsert({
            where: { key: REPLY_STYLE_SETTING_KEY },
            create: {
                key: REPLY_STYLE_SETTING_KEY,
                value: style,
                updatedBy: 'ai:style:import',
            },
            update: { value: style, updatedBy: 'ai:style:import' },
        });
    } finally {
        await prisma.$disconnect();
    }
    console.log(
        `Saved ${REPLY_STYLE_SETTING_KEY}: guide ${style.guide.length} characters, examples ${style.examples.length} characters.`,
    );
}

main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : 'Import failed.');
    process.exit(1);
});
