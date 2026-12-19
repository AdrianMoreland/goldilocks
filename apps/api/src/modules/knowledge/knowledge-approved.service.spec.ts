import { sopScopeFor } from '@goldilocks/shared-types';
import { KnowledgeService } from './knowledge.service';
import type { PrismaService } from '../../infrastructure/prisma/prisma.service';

describe('KnowledgeService.listApproved', () => {
    const row = (slug: string) => ({
        slug,
        title: slug,
        category: 'sales',
        jurisdiction: 'IE',
        owner: 'Adrian',
        status: 'approved',
        version: 3,
        contentUpdatedOn: new Date('2026-09-30T00:00:00Z'),
        updatedAt: new Date('2026-12-01T10:00:00.000Z'),
        markdown: '## Purpose\nx',
    });

    it('asks only for approved SOPs, in slug order, so the assistant never sees a draft or a retired one', async () => {
        const findMany = jest.fn().mockResolvedValue([row('a'), row('b')]);
        const service = new KnowledgeService(
            {
                kbDocument: { findMany },
            } as unknown as PrismaService,
            {} as never,
        );

        const docs = await service.listApproved(
            sopScopeFor({ branchRegion: 'IE', admin: false }),
        );

        expect(findMany).toHaveBeenCalledWith({
            where: {
                status: 'approved',
                category: { not: 'meta' },
                jurisdiction: { in: ['IE', 'all'] },
                visibility: { in: ['all', 'ie_only'] },
            },
            orderBy: { slug: 'asc' },
        });
        expect(docs.map((doc) => doc.slug)).toEqual(['a', 'b']);
        expect(docs[0]).toMatchObject({
            status: 'approved',
            contentUpdatedOn: '2026-09-30',
        });
    });

    it('matches no document for a scope with no entries (fails closed)', async () => {
        const findMany = jest.fn().mockResolvedValue([]);
        const service = new KnowledgeService(
            { kbDocument: { findMany } } as unknown as PrismaService,
            {} as never,
        );

        await service.listApproved(
            sopScopeFor({ branchRegion: 'UK', admin: false }),
        );

        const where = findMany.mock.calls[0][0].where;
        expect(where.jurisdiction.in).toEqual([]);
        expect(where.visibility.in).toEqual([]);
        expect(where.category).toEqual({ not: 'meta' });
    });
});
