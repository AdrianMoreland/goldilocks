import { splitVat, toCents, type VatLine } from './line-vat';

const line = (net: number, kind: VatLine['kind']): VatLine => ({ net, kind });

describe('toCents', () => {
    it('reads printed money, with or without a currency sign', () => {
        expect(toCents('1,234.56')).toBe(123456);
        expect(toCents('€7,500.00')).toBe(750000);
        expect(toCents('22.22')).toBe(2222);
        expect(toCents('')).toBeNull();
    });
});

describe('splitVat', () => {
    it('puts the VAT on the silver when gold on the same document carries none', () => {
        const out = splitVat(
            [line(100000, 'gold'), line(9660, 'silver')],
            2222,
            111882,
            23,
        );
        expect(out).toEqual([0, 2222]);
    });

    it('covers delivery as well as silver when the printed VAT says so, to the exact cent', () => {
        const out = splitVat(
            [line(3333, 'silver'), line(3333, 'silver'), line(1000, 'other')],
            1763,
            9429,
            23,
        );
        expect(out).toEqual([767, 767, 229]);
    });

    it('adds nothing when the line amounts already make up the total', () => {
        expect(splitVat([line(12300, 'silver')], 2300, 12300, 23)).toBe(
            'included',
        );
    });

    it('adds nothing when there is no VAT', () => {
        expect(splitVat([line(5000, 'gold')], 0, 5000, 23)).toEqual([0]);
    });

    it('does not guess when the VAT matches no set of lines', () => {
        expect(splitVat([line(10000, 'silver')], 555, 10555, 23)).toBeNull();
    });
});
