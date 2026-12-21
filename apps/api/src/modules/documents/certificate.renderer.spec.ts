import { COMPANY, type CertificateReady } from '@goldilocks/shared-types';
import { renderCertificate } from './certificate.renderer';
import { pageText, readPdf } from './testing/pdf-read';

const goldCoins: CertificateReady = {
    kind: 'CERTIFICATE',
    customerId: 1,
    invoiceRefs: ['INV-TEST-1'],
    verificationDate: '2026-12-20',
    representative: 'Pat Example',
    products: [
        {
            name: 'Austrian Philharmonic Gold Coin',
            family: 'GOLD_COIN',
            quantity: 2,
            unit: 'oz',
            unitWeight: 1,
            purityPermille: 999.9,
            mint: 'Austrian Mint',
        },
    ],
};

const text = async (draft: CertificateReady, name = 'Test Customer Ltd') => {
    const read = readPdf(await renderCertificate(draft, name));
    return { read, all: read.pages.map(pageText).join(' ') };
};

describe('renderCertificate', () => {
    it('prints the company details block at the foot, as in the template', async () => {
        const { all } = await text(goldCoins);
        expect(all).toContain('COMPANY DETAILS');
        expect(all).toContain(COMPANY.legalName);
        expect(all).toContain(COMPANY.phone);
    });

    it('prints the gold coin statement from the draft, matching the worked example', async () => {
        const { read, all } = await text(goldCoins);
        expect(read.pages).toHaveLength(1);
        expect(all).toContain('Gold Bullion Verification Statement');
        expect(all).toContain('Test Customer Ltd');
        expect(all).toContain('20 December 2026');
        expect(all).toContain('INV-TEST-1');
        expect(all).toContain('Austrian Philharmonic Gold Coin');
        expect(all).toContain('1 troy ounce per coin');
        expect(all).toContain('999.9 fine gold (24 carat)');
        expect(all).toContain('2 troy ounces (62.21 grams)');
        expect(all).toContain('62.2 grams (2 troy ounces)');
        expect(all).toContain('fully tested and verified both of the coins');
        expect(all).toContain(
            'It is not a certificate issued by the Austrian Mint.',
        );
        expect(all).toContain(`Authorised on behalf of ${COMPANY.tradingName}`);
        expect(all).toContain('Pat Example');
    });

    it('uses the silver bar variant and refiner wording', async () => {
        const { all } = await text({
            ...goldCoins,
            products: [
                {
                    name: 'Silver Bar',
                    family: 'SILVER_BAR',
                    quantity: 3,
                    unit: 'g',
                    unitWeight: 100,
                    purityPermille: 999,
                    mint: 'Example Refiner',
                },
            ],
        });
        expect(all).toContain('Silver Bullion Verification Statement');
        expect(all).toContain('100 grams per bar');
        expect(all).toContain('999 fine silver');
        expect(all).toContain('fully tested and verified all 3 of the bars');
        expect(all).toContain('not a certificate issued by Example Refiner.');
    });

    it('titles a mixed gold and silver statement neutrally and lists every invoice', async () => {
        const { all } = await text({
            ...goldCoins,
            invoiceRefs: ['INV-TEST-1', 'INV-TEST-2'],
            products: [
                ...goldCoins.products,
                {
                    ...goldCoins.products[0],
                    name: 'Silver Maple',
                    family: 'SILVER_COIN',
                    purityPermille: 999.9,
                },
            ],
        });
        expect(all).toContain('Precious Metals Verification Statement');
        expect(all).toContain('INV-TEST-1, INV-TEST-2');
        expect(all).toContain('Silver Maple');
    });

    it('names the invoice, not the customer, in the footer and metadata', async () => {
        const { read, all } = await text(goldCoins);
        expect(all).toContain(
            'Verification statement INV-TEST-1 · Page 1 of 1',
        );
        expect(JSON.stringify(read.info)).not.toContain('Test Customer');
    });

    it('starts a second page when many products overflow', async () => {
        const many = Array.from({ length: 14 }, (_, i) => ({
            ...goldCoins.products[0],
            name: `Coin ${i + 1}`,
        }));
        const { read } = await text({ ...goldCoins, products: many });
        expect(read.pages.length).toBeGreaterThan(1);
        expect(pageText(read.pages[read.pages.length - 1])).toContain(
            'Page ' + read.pages.length + ' of ' + read.pages.length,
        );
    });
});
