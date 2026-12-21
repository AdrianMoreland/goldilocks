import { UnprocessableEntityException } from '@nestjs/common';
import { CertificateImportService } from './certificate-import.service';
import { ImportRefused, type PageText } from './pdf-text';
import { buildImportFixture } from '../testing/import-fixture';
import { readPdf } from '../testing/pdf-read';

const pageOf = async (
    options?: Parameters<typeof buildImportFixture>[0],
): Promise<PageText> => {
    const p = readPdf(await buildImportFixture(options)).pages[0];
    return {
        width: p.width,
        height: p.height,
        items: p.items.map((i) => ({ str: i.str.trim(), x: i.x, y: i.y })),
    };
};

const TODAY = new Date('2026-12-21T10:00:00Z');

function setup(page: PageText | Error, over: Record<string, unknown> = {}) {
    const prisma = {
        salesProduct: {
            findMany: jest.fn().mockResolvedValue([
                {
                    name: 'Imaginary Refinery 1oz bar',
                    metal: 'GOLD',
                    refinery: 'Imaginary Refinery',
                    weightLabel: '1oz',
                    purityPermille: { toString: () => '999.9' },
                },
            ]),
        },
        productAlias: { findMany: jest.fn().mockResolvedValue([]) },
        customer: {
            findMany: jest
                .fn()
                .mockResolvedValue([{ id: 9, name: 'Imaginary Customer' }]),
        },
        ...over,
    };
    const audit = { record: jest.fn().mockResolvedValue(undefined) };
    const reader = {
        read: jest.fn(() =>
            page instanceof Error
                ? Promise.reject(page)
                : Promise.resolve(page),
        ),
    };
    const service = new CertificateImportService(
        prisma as never,
        audit as never,
        reader,
    );
    return { service, prisma, audit };
}

describe('CertificateImportService', () => {
    it('drafts a statement from a sales order, matching the product and the customer', async () => {
        const { service, audit } = setup(await pageOf());
        const out = await service.importCertificate(
            'a@x.test',
            new Uint8Array(),
            TODAY,
        );
        expect(out).toMatchObject({
            source: 'IMPORT',
            documentKind: 'SALES_ORDER',
            documentNo: 'SOR-000456',
            customerLinked: true,
            customerName: 'Imaginary Customer',
            notes: [],
        });
        expect(out.draft).toMatchObject({
            customerId: 9,
            invoiceRefs: ['SOR-000456'],
            verificationDate: '2026-12-21',
        });
        expect(out.draft.products).toEqual([
            {
                name: 'Imaginary Refinery 1oz bar',
                family: 'GOLD_BAR',
                quantity: 30,
                unit: 'oz',
                unitWeight: 1,
                purityPermille: 999.9,
                mint: 'Imaginary Refinery',
            },
        ]);
        expect(out.draft).not.toHaveProperty('customerName');
        expect(audit.record).toHaveBeenCalledWith(
            'a@x.test',
            'documents.generate',
            'CERTIFICATE import SALES_ORDER SOR-000456',
        );
        expect(JSON.stringify(audit.record.mock.calls)).not.toContain(
            'Imaginary Customer',
        );
    });

    it('reads an unknown product from its printed text and says so, and keeps the typed customer name', async () => {
        const { service, prisma } = setup(await pageOf({ kind: 'INVOICE' }), {
            salesProduct: { findMany: jest.fn().mockResolvedValue([]) },
            customer: { findMany: jest.fn().mockResolvedValue([]) },
        });
        void prisma;
        const out = await service.importCertificate(
            'a@x.test',
            new Uint8Array(),
            TODAY,
        );
        expect(out.customerLinked).toBe(false);
        expect(out.draft.customerId).toBeNull();
        expect(out.draft.customerName).toBe('Imaginary Customer');
        expect(out.draft.products[0]).toMatchObject({
            family: 'GOLD_BAR',
            quantity: 30,
            unitWeight: 1,
            purityPermille: 999.9,
        });
        expect(out.notes.join(' ')).toContain('not in the product table');
        expect(out.notes.join(' ')).toContain(
            'purity 999.9 is read from the printed text',
        );
        expect(out.notes.join(' ')).toContain('No customer in Goldilocks');
    });

    it('does not link when two customers share the name', async () => {
        const { service } = setup(await pageOf(), {
            customer: {
                findMany: jest.fn().mockResolvedValue([
                    { id: 1, name: 'Imaginary Customer' },
                    { id: 2, name: 'Imaginary Customer' },
                ]),
            },
        });
        const out = await service.importCertificate(
            'a@x.test',
            new Uint8Array(),
            TODAY,
        );
        expect(out.customerLinked).toBe(false);
        expect(out.notes.join(' ')).toContain('More than one customer');
    });

    it('leaves out a line that is not gold or silver and refuses when nothing is left', async () => {
        const { service } = setup(
            await pageOf({
                lines: [
                    {
                        name: 'Storage fee',
                        quantity: '1.00',
                        unit: '50.00',
                        amount: '50.00',
                    },
                ],
            }),
            { salesProduct: { findMany: jest.fn().mockResolvedValue([]) } },
        );
        await expect(
            service.importCertificate('a@x.test', new Uint8Array(), TODAY),
        ).rejects.toThrow('no gold or silver items');
    });

    it('turns an unreadable file into 422', async () => {
        const { service } = setup(new ImportRefused('The file is not a PDF.'));
        await expect(
            service.importCertificate('a@x.test', new Uint8Array(), TODAY),
        ).rejects.toBeInstanceOf(UnprocessableEntityException);
    });
});
