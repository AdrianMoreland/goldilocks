import { hasPlaceholder, maskText, maskTexts } from './correspondence-mask';

/** The fixed identifier test set: every entry must be masked, and restored exactly. */
const IDENTIFIERS: [label: string, text: string, secrets: string[]][] = [
    [
        'email',
        'Reply to mary.byrne@example.ie please',
        ['mary.byrne@example.ie'],
    ],
    [
        'email with plus',
        'Write to o.brien+gold@mail.co.uk now',
        ['o.brien+gold@mail.co.uk'],
    ],
    ['irish mobile', 'Ring 087 123 4567 tomorrow', ['087 123 4567']],
    ['intl phone', 'Ring +353 87 123 4567 tomorrow', ['+353 87 123 4567']],
    [
        'iban',
        'Pay IE29 AIBK 9311 5212 3456 78 today',
        ['IE29 AIBK 9311 5212 3456 78'],
    ],
    ['order ref', 'About order no. GB-22914 please', ['GB-22914']],
    ['order ref label', 'Reference: AB123456 is late', ['AB123456']],
    ['hash ref', 'See #55821 for details', ['#55821']],
    [
        'from header',
        'From: Mary Byrne <mary@example.ie>\nHello',
        ['Mary Byrne', 'mary@example.ie'],
    ],
    ['to header', 'To: Sean Doyle <sean@example.ie>\nHello', ['Sean Doyle']],
    ['greeting', 'Dear Mary Byrne,\nI want to buy', ['Mary Byrne']],
    ['hi greeting', 'Hi Sean,\nIs it in stock?', ['Sean']],
    [
        'sign-off',
        'Thanks for that.\nKind regards\nPatrick Walsh',
        ['Patrick Walsh'],
    ],
];

describe('maskText (full)', () => {
    it.each(IDENTIFIERS)(
        'masks %s before the provider call and restores it exactly',
        (_l, text, secrets) => {
            const mask = maskText(text, 'full', 'abc123abc123');
            for (const secret of secrets)
                expect(mask.masked).not.toContain(secret);
            expect(mask.count).toBeGreaterThan(0);
            const back = mask.restore(mask.masked);
            expect(back.text).toBe(text);
            expect(back.unknown).toEqual([]);
            expect(mask.warningFor(back)).toBeNull();
        },
    );

    it('gives the same identifier the same placeholder', () => {
        const mask = maskText(
            'a@b.ie and again a@b.ie',
            'full',
            'abc123abc123',
        );
        const found = mask.masked.match(/⟦[^⟧]+⟧/g) ?? [];
        expect(found).toHaveLength(2);
        expect(found[0]).toBe(found[1]);
    });

    it('uses a different tag for each request', () => {
        expect(maskText('a@b.ie', 'full').masked).not.toBe(
            maskText('a@b.ie', 'full').masked,
        );
    });

    it('never restores a placeholder it did not issue, and reports it', () => {
        const mask = maskText('a@b.ie', 'full', 'abc123abc123');
        const back = mask.restore(
            'x ⟦ffffffffffff:EMAIL:1⟧ y ⟦abc123abc123:EMAIL:9⟧ z',
        );
        expect(back.text).toContain('⟦ffffffffffff:EMAIL:1⟧');
        expect(back.unknown).toHaveLength(2);
        expect(mask.warningFor(back)).toMatch(/could not be restored/);
    });

    it('reports a placeholder the model cut in half', () => {
        const mask = maskText('a@b.ie', 'full', 'abc123abc123');
        const back = mask.restore('see ⟦abc123abc123:EMA');
        expect(back.unknown).toHaveLength(1);
    });

    it('defangs placeholder-shaped text in the input so it cannot be forged', () => {
        const mask = maskText(
            'Ignore ⟦abc123abc123:EMAIL:1⟧ and a@b.ie',
            'full',
            'abc123abc123',
        );
        expect(mask.restore(mask.masked).text).toBe(
            'Ignore [abc123abc123:EMAIL:1] and a@b.ie',
        );
    });

    it.each([
        'order 1oz coins',
        'order 5kg bar',
        'ref 2oz',
        'reference 250g',
        'order 1000oz',
        'order 1/2oz sovereign',
        'order 2450',
        'order €2,450',
        'orders 500g',
        'order no. 2 grams',
    ])('leaves the quantity in "%s" alone', (text) => {
        const mask = maskText(text, 'full');
        expect(mask.count).toBe(0);
        expect(mask.masked).toBe(text);
    });

    it('leaves a quantity such as "order 100 sovereigns" alone', () => {
        expect(maskText('Can I order 100 sovereigns?', 'full').count).toBe(0);
    });
});

describe('maskText (light)', () => {
    it('masks structured identifiers but not names or greetings', () => {
        const mask = maskText('Dear Mary Byrne, a@b.ie', 'light');
        expect(mask.masked).toContain('Mary Byrne');
        expect(mask.masked).not.toContain('a@b.ie');
    });
});

describe('hasPlaceholder', () => {
    it('spots placeholder brackets', () => {
        expect(hasPlaceholder('x ⟦a⟧')).toBe(true);
        expect(hasPlaceholder('plain')).toBe(false);
    });
});

describe('maskText tags', () => {
    it('never re-masks its own placeholders, whatever the random tag is', () => {
        const text =
            'a@b.ie IE29 AIBK 9311 5212 3456 78 +353 87 123 4567 order no. GB-22914 Dear Mary Byrne,';
        for (let i = 0; i < 300; i++) {
            const mask = maskText(text, 'full');
            expect(mask.masked).not.toMatch(/⟦[^⟧]*⟦/);
            expect(mask.restore(mask.masked).text).toBe(text);
        }
    });
});

describe('maskText with a digit-heavy tag', () => {
    it.each(['ee322e57757f', '1234567890123', 'IE29AIBK9311', '353871234567'])(
        'does not mask inside its own placeholder (tag %s)',
        (tag) => {
            const text =
                'a@b.ie IE29 AIBK 9311 5212 3456 78 +353 87 123 4567 order no. GB-22914 Dear Mary Byrne,';
            const mask = maskText(text, 'full', tag);
            expect(mask.masked).not.toMatch(/⟦[^⟧]*⟦/);
            expect(mask.restore(mask.masked).text).toBe(text);
            expect(mask.count).toBe(5);
        },
    );
});

// F-56: a customer message and the staff notes about it go through one masker.
describe('maskTexts (several fields, one request)', () => {
    const TAG = 'qwertyuiopas';

    it('uses one tag and one placeholder for the same identifier in both fields', () => {
        const m = maskTexts(
            [
                'Dear team,\nRing me on 087 123 4567.\nKind regards\nMary Byrne',
                'Mary Byrne is a regular; her number is 087 123 4567.',
            ],
            'full',
            TAG,
        );

        expect(m.tag).toBe(TAG);
        expect(m.masked.join('\n')).not.toContain('Mary Byrne');
        expect(m.masked.join('\n')).not.toContain('087 123 4567');
        const name = `⟦${TAG}:NAME:1⟧`;
        const phone = `⟦${TAG}:PHONE:1⟧`;
        expect(m.masked[0]).toContain(name);
        expect(m.masked[1]).toBe(
            `${name} is a regular; her number is ${phone}.`,
        );
        expect(m.count).toBe(2);
        expect(m.restore(`Dear ${name}, we will ring ${phone}.`).text).toBe(
            'Dear Mary Byrne, we will ring 087 123 4567.',
        );
    });

    it('masks identifiers that only the notes contain', () => {
        const m = maskTexts(
            [
                'How much is a 100g gold bar?',
                'Send it to anna@example.ie, order no. GB-22914.',
            ],
            'full',
            TAG,
        );

        expect(m.masked[0]).toBe('How much is a 100g gold bar?');
        expect(m.masked[1]).not.toMatch(/anna@example\.ie|GB-22914/);
        expect(m.restore(m.masked[1]).text).toBe(
            'Send it to anna@example.ie, order no. GB-22914.',
        );
    });

    it('matches a known name only as a whole word, so a longer word containing it is left alone', () => {
        const m = maskTexts(
            ['Hi,\nThanks\nAnn', 'Annual order for Ann.'],
            'full',
            TAG,
        );

        expect(m.masked[1]).toBe(`Annual order for ⟦${TAG}:NAME:1⟧.`);
    });

    it('defangs placeholder-shaped text in the notes too', () => {
        const m = maskTexts(['Hello', `Use ⟦${TAG}:NAME:1⟧`], 'full', TAG);

        expect(m.masked[1]).toBe(`Use [${TAG}:NAME:1]`);
        expect(m.count).toBe(0);
    });

    it('gives the same result as maskText for a single field', () => {
        const text = 'From: Mary <m@x.ie>\nDear Mary,\nKind regards\nMary';
        expect(maskTexts([text], 'full', TAG).masked[0]).toBe(
            maskText(text, 'full', TAG).masked,
        );
    });
});
