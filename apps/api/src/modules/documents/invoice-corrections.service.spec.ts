import {
    BadRequestException,
    ConflictException,
    NotFoundException,
    UnprocessableEntityException,
} from '@nestjs/common';
import { InvoiceCorrectionsService } from './invoice-corrections.service';
import { buildInvoiceFixture } from './testing/invoice-fixture';

interface Stored {
    version: number;
    recordId: number;
    sha256: string;
    content: Buffer;
}

function setup() {
    const stored: Stored[] = [];
    const tx = {
        documentRecord: {
            create: jest
                .fn()
                .mockImplementation(() => ({ id: 100 + stored.length })),
        },
        documentFile: {
            create: jest.fn().mockImplementation(
                ({
                    data,
                }: {
                    data: {
                        content: Buffer;
                        sha256: string;
                        recordId: number;
                    };
                }) => {
                    stored.push({
                        version: stored.length,
                        recordId: data.recordId,
                        sha256: data.sha256,
                        content: Buffer.from(data.content),
                    });
                    return {};
                },
            ),
        },
        invoiceCorrection: {
            create: jest.fn().mockImplementation(() => ({ id: 7 })),
        },
        bcFollowUp: {
            create: jest.fn().mockResolvedValue({}),
            update: jest.fn().mockResolvedValue({}),
        },
    };
    const row = (s: Stored) => ({
        version: s.version,
        recordId: s.recordId,
        sha256: s.sha256,
        record: { file: { content: s.content } },
    });
    const prisma = {
        invoiceCorrection: {
            findUnique: jest
                .fn()
                .mockImplementation(
                    ({
                        where,
                    }: {
                        where: { invoiceNo_version: { version: number } };
                    }) => {
                        const s = stored[where.invoiceNo_version.version];
                        return s ? row(s) : null;
                    },
                ),
            findFirst: jest.fn().mockImplementation(() => {
                const s = stored[stored.length - 1];
                return s ? row(s) : null;
            }),
            findMany: jest.fn().mockImplementation(() =>
                stored.map((s) => ({
                    version: s.version,
                    createdAt: new Date('2026-12-20T10:00:00Z'),
                    createdBy: 'staff@example.test',
                    reason: s.version === 0 ? 'Original as issued' : 'why',
                })),
            ),
        },
        bcFollowUp: {
            findMany: jest.fn(),
            findUnique: jest.fn(),
            update: jest.fn(),
        },
        $transaction: jest.fn((fn: (t: typeof tx) => unknown) => fn(tx)),
    };
    const audit = { record: jest.fn().mockResolvedValue(undefined) };
    const service = new InvoiceCorrectionsService(
        prisma as never,
        audit as never,
    );
    return { service, prisma, tx, audit, stored };
}

const edit = {
    baseVersion: 0,
    reason: 'Serial was missing on the original',
    edits: [
        {
            kind: 'REPLACE_TEXT' as const,
            role: 'SERIAL' as const,
            lineIndex: 0,
            oldText: 'AB-000101',
            newText: 'AB-000199',
        },
    ],
};

describe('InvoiceCorrectionsService.upload', () => {
    it('stores a new invoice as version 0 and audits with the invoice number only', async () => {
        const { service, tx, audit, stored } = setup();
        const state = await service.upload(
            'staff@example.test',
            await buildInvoiceFixture(),
        );
        expect(state).toMatchObject({
            invoiceNo: 'INV-000123',
            version: 0,
            sameAsOriginal: true,
        });
        expect(state.lines[0]).toEqual({
            productName: 'Silver Bar 100 oz',
            serial: 'AB-000101',
            comment: 'Stored in the vault (annual fee applies)',
        });
        expect(stored).toHaveLength(1);
        expect(tx.invoiceCorrection.create).toHaveBeenCalledWith({
            data: expect.objectContaining({
                version: 0,
                reason: 'Original as issued',
            }),
        });
        const detail = audit.record.mock.calls[0][2] as string;
        expect(detail).toBe(
            'INVOICE_CORRECTION record 100, invoice INV-000123, version 0',
        );
        expect(detail).not.toMatch(/Imaginary|Customer/);
    });

    it('does not store the same invoice twice and says when the file differs', async () => {
        const { service, tx, stored } = setup();
        await service.upload('a@example.test', await buildInvoiceFixture());
        const other = await buildInvoiceFixture({
            lines: [{ name: 'Silver Bar 100 oz Z', amount: '€7,500.00' }],
        });
        const state = await service.upload('b@example.test', other);
        expect(tx.invoiceCorrection.create).toHaveBeenCalledTimes(1);
        expect(stored).toHaveLength(1);
        expect(state.sameAsOriginal).toBe(false);
    });

    it('turns away something that is not a readable invoice', async () => {
        const { service } = setup();
        await expect(
            service.upload('a@example.test', Buffer.from('not a pdf')),
        ).rejects.toBeInstanceOf(UnprocessableEntityException);
    });
});

describe('InvoiceCorrectionsService.apply', () => {
    it('stores the next version, a follow-up and an audit row without the reason or text', async () => {
        const { service, tx, audit, stored } = setup();
        await service.upload('a@example.test', await buildInvoiceFixture());
        const state = await service.apply('a@example.test', 'INV-000123', edit);
        expect(state.version).toBe(1);
        expect(stored).toHaveLength(2);
        expect(tx.bcFollowUp.create).toHaveBeenCalledWith({
            data: { correctionId: 7 },
        });
        const call = audit.record.mock.calls.at(-1) as unknown[];
        expect(call[1]).toBe('documents.correct-invoice');
        expect(call[2]).toBe(
            'INVOICE_CORRECTION record 101, invoice INV-000123, version 1',
        );
        expect(String(call[2])).not.toContain('Serial was missing');
        expect(String(call[2])).not.toContain('AB-000101');
        expect(String(call[2])).not.toContain('AB-000199');
    });

    it('answers 409 when the version moved', async () => {
        const { service } = setup();
        await service.upload('a@example.test', await buildInvoiceFixture());
        await service.apply('a@example.test', 'INV-000123', edit);
        await expect(
            service.apply('b@example.test', 'INV-000123', edit),
        ).rejects.toBeInstanceOf(ConflictException);
    });

    it('refuses with 422 when an edit cannot be made', async () => {
        const { service } = setup();
        await service.upload('a@example.test', await buildInvoiceFixture());
        await expect(
            service.apply('a@example.test', 'INV-000123', {
                ...edit,
                edits: [
                    {
                        kind: 'ADD_LINE_COMMENT',
                        lineIndex: 2,
                        text: 'Serials: x1',
                    },
                ],
            }),
        ).rejects.toBeInstanceOf(UnprocessableEntityException);
    });

    it('turns an unknown invoice into 404 and a bad number into 400', async () => {
        const { service } = setup();
        await expect(
            service.apply('a@example.test', 'INV-000999', edit),
        ).rejects.toBeInstanceOf(NotFoundException);
        await expect(
            service.apply('a@example.test', '../etc', edit),
        ).rejects.toBeInstanceOf(BadRequestException);
    });
});

describe('InvoiceCorrectionsService.download and follow-ups', () => {
    it('downloads a version and audits it', async () => {
        const { service, audit } = setup();
        await service.upload('a@example.test', await buildInvoiceFixture());
        const file = await service.download('a@example.test', 'INV-000123', 0);
        expect(file.filename).toBe('invoice-INV-000123-v0.pdf');
        expect(Buffer.from(file.bytes).subarray(0, 5).toString()).toBe('%PDF-');
        expect(audit.record).toHaveBeenLastCalledWith(
            'a@example.test',
            'documents.download',
            'INVOICE_CORRECTION record 100, invoice INV-000123, version 0',
        );
    });

    it('404s a version that does not exist', async () => {
        const { service } = setup();
        await expect(
            service.download('a@example.test', 'INV-000123', 3),
        ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('ticks a follow-up as done once and audits it', async () => {
        const { service, prisma, tx, audit } = setup();
        prisma.bcFollowUp.findUnique.mockResolvedValue({
            id: 3,
            state: 'BC_PENDING',
            correction: { invoiceNo: 'INV-000123', version: 1 },
        });
        prisma.bcFollowUp.findMany.mockResolvedValue([]);
        await service.markDone('a@example.test', 3);
        expect(tx.bcFollowUp.update).toHaveBeenCalledWith({
            where: { id: 3 },
            data: expect.objectContaining({
                state: 'BC_DONE',
                doneBy: 'a@example.test',
            }),
        });
        expect(audit.record).toHaveBeenCalledWith(
            'a@example.test',
            'documents.bc-follow-up',
            'INVOICE_CORRECTION invoice INV-000123, version 1, done in BC',
            expect.anything(),
        );
    });
});
