import type { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import { GetBranchTool } from './get-branch.tool';

const row = (over: Record<string, unknown>) => ({
    id: 1,
    name: 'Dublin City Centre',
    address: '1 Example St, Dublin 2',
    region: 'IE',
    currency: 'EUR',
    phone: '+353 1 000 0000',
    openingHours: 'Mon-Fri 9:30-17:30',
    createdAt: new Date(),
    ...over,
});

function tool(rows: unknown[]) {
    const prisma = { branch: { findMany: jest.fn().mockResolvedValue(rows) } };
    return new GetBranchTool(prisma as unknown as PrismaService);
}

describe('GetBranchTool', () => {
    it('returns the stored details for a fuzzy match', async () => {
        const result = (await tool([row({}), row({ id: 2, name: 'Cork' })]).run(
            { query: 'dublin' },
        )) as { matchCount: number; branches: unknown[] };
        expect(result.matchCount).toBe(1);
        expect(result.branches[0]).toEqual({
            name: 'Dublin City Centre',
            address: '1 Example St, Dublin 2',
            region: 'IE',
            phone: '+353 1 000 0000',
            openingHours: 'Mon-Fri 9:30-17:30',
        });
    });

    it('says nothing matched rather than guessing', async () => {
        const result = (await tool([row({})]).run({ query: 'Galway' })) as {
            matchCount: number;
            branches?: unknown;
        };
        expect(result.matchCount).toBe(0);
        expect(result.branches).toBeUndefined();
    });

    it('passes nulls through without inventing values', async () => {
        const result = (await tool([
            row({ name: 'Cork', phone: null, openingHours: null }),
        ]).run({ query: 'Cork' })) as {
            branches: { phone: unknown; openingHours: unknown; note: string }[];
        };
        expect(result.branches[0].phone).toBeNull();
        expect(result.branches[0].openingHours).toBeNull();
        expect(result.branches[0].note).toMatch(/null/);
    });
});
