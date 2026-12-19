import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parseKbDocument, type KbDocument } from '@goldilocks/shared-types';

/** Where the approved SOPs live in the repository. */
export const SOP_DIR = join(__dirname, '../../../../../../docs/sops');

/** The approved SOPs as the repository has them: no database, no credentials. */
export async function approvedSopsFromFiles(
    dir: string = SOP_DIR,
): Promise<KbDocument[]> {
    const names = (await readdir(dir)).filter((n) => n.endsWith('.md')).sort();
    const docs: KbDocument[] = [];
    for (const name of names) {
        const parsed = parseKbDocument(await readFile(join(dir, name), 'utf8'));
        if (!parsed.ok) continue;
        const { frontmatter: fm, body } = parsed.doc;
        if (fm.status !== 'approved') continue;
        docs.push({
            slug: fm.slug,
            title: fm.title,
            category: fm.category,
            jurisdiction: fm.jurisdiction,
            owner: fm.owner,
            status: fm.status,
            visibility: 'ie_only',
            version: fm.version,
            contentUpdatedOn: fm.updatedAt,
            updatedAt: new Date(`${fm.updatedAt}T00:00:00.000Z`).toISOString(),
            markdown: body,
        });
    }
    // The database serves them by slug, and the prompt must be built in the same order.
    return docs.sort((a, b) => a.slug.localeCompare(b.slug));
}
