import {
    ForbiddenException,
    Injectable,
    NotFoundException,
} from '@nestjs/common';
import type { Prisma } from '../../../prisma/generated/client';
import type {
    CompetitorNote,
    CreateCompetitorNote,
} from '@goldilocks/shared-types';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';

/** How many of the newest notes the list shows. */
export const COMPETITOR_NOTES_SHOWN = 500;

export interface NoteViewer {
    id: string;
    admin: boolean;
}

const withAuthor = {
    createdBy: { select: { firstName: true, lastName: true, email: true } },
} satisfies Prisma.CompetitorNoteInclude;

type NoteRow = Prisma.CompetitorNoteGetPayload<{ include: typeof withAuthor }>;

const authorName = (author: NoteRow['createdBy']): string | null =>
    author
        ? `${author.firstName} ${author.lastName}`.trim() || author.email
        : null;

const toDto = (row: NoteRow, viewer: NoteViewer): CompetitorNote => ({
    id: row.id,
    competitor: row.competitor,
    product: row.product,
    priceEur: Number(row.priceEur),
    checkedOn: row.checkedOn.toISOString().slice(0, 10),
    addedBy: authorName(row.createdBy),
    canRemove: viewer.admin || row.createdById === viewer.id,
});

/**
 * Manual notes of competitors' prices (F-10). Reference only: nothing here reads or feeds any
 * price calculation.
 */
@Injectable()
export class CompetitorNotesService {
    constructor(private readonly prisma: PrismaService) {}

    async list(viewer: NoteViewer): Promise<CompetitorNote[]> {
        const rows = await this.prisma.competitorNote.findMany({
            orderBy: [{ checkedOn: 'desc' }, { id: 'desc' }],
            take: COMPETITOR_NOTES_SHOWN,
            include: withAuthor,
        });
        return rows.map((r) => toDto(r, viewer));
    }

    async create(
        viewer: NoteViewer,
        { checkedOn, ...body }: CreateCompetitorNote,
    ): Promise<CompetitorNote> {
        const row = await this.prisma.competitorNote.create({
            data: {
                ...body,
                checkedOn: new Date(`${checkedOn}T00:00:00Z`),
                createdById: viewer.id,
            },
            include: withAuthor,
        });
        return toDto(row, viewer);
    }

    async remove(viewer: NoteViewer, id: number): Promise<void> {
        const row = await this.prisma.competitorNote.findUnique({
            where: { id },
            select: { createdById: true },
        });
        if (!row) throw new NotFoundException('Note not found');
        if (!viewer.admin && row.createdById !== viewer.id) {
            throw new ForbiddenException(
                'Only the person who added this note, or an admin, can remove it.',
            );
        }
        await this.prisma.competitorNote.deleteMany({ where: { id } });
    }
}
