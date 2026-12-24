import {
    detectMetal,
    detectMint,
    printedMetal,
    printedPurityPermille,
} from './detect';

describe('detectMetal', () => {
    it.each([
        [
            'Valcambi Suisse 1oz bar 0.999/.9999 Purity - 24 Carat - Gold',
            'GOLD',
        ],
        ['Silver - 100 oz bar', 'SILVER'],
        ['Gold and Silver set', null],
        ['Platinum Valcambi bar', null],
        ['Storage fee', null],
    ])('%s', (text, metal) => expect(detectMetal(text)).toBe(metal));
});

describe('printedPurityPermille', () => {
    it.each([
        ['0.999/.9999 Purity - 24 Carat - Gold', 999.9],
        ['.9999 fine', 999.9],
        ['0.999 purity', 999],
        ['0.9167 Gold', 916.7],
        ['999.9 purity', 999.9],
        ['99.99% pure', 999.9],
        ['Bonded storage, 1% fee', null],
        ['1oz bar', null],
    ])('%s', (text, purity) =>
        expect(printedPurityPermille(text)).toBe(purity),
    );
});

describe('detectMint', () => {
    it('names the refiner on the line', () => {
        expect(detectMint('Valcambi Suisse 1oz bar')).toBe('Valcambi');
        expect(detectMint('Argor-Heraeus 100g bar')).toBe('Argor-Heraeus');
        expect(detectMint('Silver - 100 oz bar')).toBeNull();
    });
});

describe('printedMetal', () => {
    it.each([
        ['Half Sovereign', '', 'GOLD', true],
        ['50g CombiBar - Valcambi Suisse', 'VC100001', 'GOLD', true],
        ['Silver - 50g bar', 'Investment Grade Gold Bullion', 'SILVER', false],
        ['1oz bar', 'Investment Grade Silver', 'SILVER', false],
        ['Platinum - 1oz bar', '', null, false],
        ['Safe Deposit Box Rental', '', null, false],
    ])('%s, %s is %s', (name, description, metal, assumed) => {
        expect(printedMetal(name, description)).toEqual({ metal, assumed });
    });
});
