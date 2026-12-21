import { UnprocessableEntityException } from '@nestjs/common';
import { buildImportFixture } from '../testing/import-fixture';
import { DocumentDetectService } from './document-detect.service';
import { PdfTextReader } from './pdf-text';
import { readPdf } from '../testing/pdf-read';

function setup() {
    const audit = { record: jest.fn().mockResolvedValue(undefined) };
    const reader = {
        // pdfjs cannot be loaded under jest, so the fixture is read with the test reader
        read: jest.fn(async (bytes: Uint8Array) => {
            const p = readPdf(bytes).pages[0];
            return {
                width: p.width,
                height: p.height,
                items: p.items.map((i) => ({
                    str: i.str.trim(),
                    x: i.x,
                    y: i.y,
                })),
            };
        }),
    };
    const service = new DocumentDetectService(audit as never, reader);
    return { service, audit };
}

describe('DocumentDetectService', () => {
    it('names the document and audits its number only', async () => {
        const { service, audit } = setup();
        const out = await service.detect(
            'a@x.test',
            await buildImportFixture(),
        );
        expect(out).toMatchObject({
            documentNo: 'SOR-000456',
            documentKind: 'SALES_ORDER',
            customerName: 'Imaginary Customer',
            lineCount: 1,
            correctable: false,
        });
        expect(audit.record).toHaveBeenCalledWith(
            'a@x.test',
            'documents.generate',
            'DETECT SALES_ORDER SOR-000456',
        );
    });

    it('refuses a file that is not a readable document', async () => {
        const audit = { record: jest.fn() };
        const service = new DocumentDetectService(
            audit as never,
            new PdfTextReader(),
        );
        await expect(
            service.detect('a@x.test', new Uint8Array([1, 2, 3])),
        ).rejects.toThrow(UnprocessableEntityException);
        expect(audit.record).not.toHaveBeenCalled();
    });
});
