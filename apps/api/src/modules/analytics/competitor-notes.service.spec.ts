import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { CreateCompetitorNoteSchema } from '@goldilocks/shared-types';
import type { PrismaService } from '../../infrastructure/prisma/prisma.service';
import {
    COMPETITOR_NOTES_SHOWN,
    CompetitorNotesService,
} from './competitor-notes.service';

const author = { id: 'u1', admin: false };
const other = { id: 'u2', admin: false };
const admin = { id: 'u3', admin: true };

const row = {
    id: 7,
    competitor: 'Example Bullion',
    product: '1 oz Krugerrand',
    priceEur: '2150.50',
    checkedOn: new Date('2026-12-20T00:00:00Z'),
    createdById: 'u1',
    createdBy: {
        firstName: 'Sam',
        lastName: 'Byrne',
        email: 'sam@example.com',
    },
};

function setup() {
    const table = {
        findMany: jest.fn().mockResolvedValue([row]),
        findUnique: jest.fn().mockResolvedValue({ createdById: 'u1' }),
        create: jest.fn().mockResolvedValue(row),
        deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
    };
    const service = new CompetitorNotesService({
        competitorNote: table,
    } as unknown as PrismaService);
    return { table, service };
}

describe('CompetitorNotesService', () => {
    it('lists the newest first, with who added each and who may remove it', async () => {
        const { table, service } = setup();
        await expect(service.list(author)).resolves.toEqual([
            {
                id: 7,
                competitor: 'Example Bullion',
                product: '1 oz Krugerrand',
                priceEur: 2150.5,
                checkedOn: '2026-12-20',
                addedBy: 'Sam Byrne',
                canRemove: true,
            },
        ]);
        expect(table.findMany).toHaveBeenCalledWith(
            expect.objectContaining({
                orderBy: [{ checkedOn: 'desc' }, { id: 'desc' }],
                take: COMPETITOR_NOTES_SHOWN,
                include: {
                    createdBy: {
                        select: {
                            firstName: true,
                            lastName: true,
                            email: true,
                        },
                    },
                },
            }),
        );
        expect((await service.list(other))[0].canRemove).toBe(false);
        expect((await service.list(admin))[0].canRemove).toBe(true);
    });

    it('falls back to the email, then to nothing, for who added it', async () => {
        const { table, service } = setup();
        table.findMany.mockResolvedValue([
            {
                ...row,
                createdBy: { ...row.createdBy, firstName: '', lastName: '' },
            },
            { ...row, createdById: null, createdBy: null },
        ]);
        const notes = await service.list(author);
        expect(notes.map((n) => n.addedBy)).toEqual(['sam@example.com', null]);
    });

    it('saves the note under the caller', async () => {
        const { table, service } = setup();
        await service.create(author, {
            competitor: 'Example Bullion',
            product: '1 oz Krugerrand',
            priceEur: 2150.5,
            checkedOn: '2026-12-20',
        });
        expect(table.create).toHaveBeenCalledWith(
            expect.objectContaining({
                data: {
                    competitor: 'Example Bullion',
                    product: '1 oz Krugerrand',
                    priceEur: 2150.5,
                    checkedOn: new Date('2026-12-20T00:00:00Z'),
                    createdById: 'u1',
                },
            }),
        );
    });

    it('lets the author and an admin remove a note, and nobody else', async () => {
        const { table, service } = setup();
        await expect(service.remove(other, 7)).rejects.toThrow(
            ForbiddenException,
        );
        expect(table.deleteMany).not.toHaveBeenCalled();
        await service.remove(author, 7);
        await service.remove(admin, 7);
        expect(table.deleteMany).toHaveBeenCalledTimes(2);
    });

    it('says when the note is gone', async () => {
        const { table, service } = setup();
        table.findUnique.mockResolvedValue(null);
        await expect(service.remove(admin, 9)).rejects.toThrow(
            NotFoundException,
        );
    });

    it('refuses empty names, odd prices and future dates', () => {
        const good = {
            competitor: ' Example Bullion ',
            product: '1 oz Krugerrand',
            priceEur: 2150.55,
            checkedOn: '2026-01-05',
        };
        expect(CreateCompetitorNoteSchema.parse(good).competitor).toBe(
            'Example Bullion',
        );
        for (const bad of [
            { competitor: '   ' },
            { product: '' },
            { priceEur: 0 },
            { priceEur: 1.005 },
            { checkedOn: '2999-01-01' },
            { checkedOn: '2026-02-30' },
        ]) {
            expect(
                CreateCompetitorNoteSchema.safeParse({ ...good, ...bad })
                    .success,
            ).toBe(false);
        }
    });
});
