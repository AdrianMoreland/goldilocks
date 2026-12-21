import { corsDecision, originList } from './cors';

describe('corsDecision', () => {
    const staff = ['https://app.example.ie'];
    const site = ['https://shop.example.ie'];

    it('gives the staff app credentialed access everywhere', () => {
        expect(
            corsDecision('https://app.example.ie', '/orders', staff, site),
        ).toEqual({
            origin: true,
            credentials: true,
            exposedHeaders: ['Content-Disposition'],
        });
    });

    it('lets the shop use /public without credentials', () => {
        expect(
            corsDecision(
                'https://shop.example.ie',
                '/public/catalog',
                staff,
                site,
            ),
        ).toEqual({
            origin: true,
            credentials: false,
            methods: ['GET', 'HEAD', 'POST'],
        });
    });

    it('refuses the shop anywhere else, and unknown origins', () => {
        expect(
            corsDecision('https://shop.example.ie', '/orders', staff, site)
                .origin,
        ).toBe(false);
        expect(
            corsDecision('https://shop.example.ie', '/publicity', staff, site)
                .origin,
        ).toBe(false);
        expect(
            corsDecision('https://evil.example', '/public/catalog', staff, site)
                .origin,
        ).toBe(false);
        expect(
            corsDecision(undefined, '/public/catalog', staff, site).origin,
        ).toBe(false);
    });
});

describe('originList', () => {
    it('splits, trims and drops blanks', () => {
        expect(originList(' a , ,b')).toEqual(['a', 'b']);
        expect(originList(undefined)).toEqual([]);
    });
});
