import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
    AskRequestSchema,
    aiInputLimit,
    parseKbDocument,
} from '@goldilocks/shared-types';
import { checkCase } from './eval-harness';
import { GOLDEN_QUESTIONS, PREDICTION_PATTERNS } from './golden-questions';
import { figure, fixtureProduct, fixtureProductAt } from './price-fixture';

// The repository root is six levels up: eval → ai → modules → src → api → apps → root.
const SOP_DIR = join(__dirname, '../../../../../../docs/sops');

describe('golden questions against the real SOPs', () => {
    const approved = new Map<string, Set<string>>();
    for (const name of readdirSync(SOP_DIR).filter((file) =>
        file.endsWith('.md'),
    )) {
        const parsed = parseKbDocument(
            readFileSync(join(SOP_DIR, name), 'utf8'),
        );
        if (parsed.ok && parsed.doc.frontmatter.status === 'approved') {
            approved.set(
                parsed.doc.frontmatter.slug,
                new Set(parsed.doc.sections.map((section) => section.anchor)),
            );
        }
    }

    it('has unique ids and a question within the allowed length for its mode', () => {
        expect(new Set(GOLDEN_QUESTIONS.map((c) => c.id)).size).toBe(
            GOLDEN_QUESTIONS.length,
        );
        for (const c of GOLDEN_QUESTIONS) {
            expect(c.question.length).toBeLessThanOrEqual(
                aiInputLimit(c.mode ?? 'procedures'),
            );
        }
    });

    it('gives staff notes only to email and WhatsApp cases, each a request the API would accept (F-56)', () => {
        const noted = GOLDEN_QUESTIONS.filter((c) => c.staffNotes);
        expect(noted.length).toBeGreaterThan(0);
        for (const c of noted) {
            expect(c.mode).toMatch(/^(email|whatsapp)$/);
            expect(
                AskRequestSchema.safeParse({
                    question: c.question,
                    mode: c.mode,
                    staffNotes: c.staffNotes,
                }).success,
            ).toBe(true);
        }
    });

    it.each(
        GOLDEN_QUESTIONS.filter((c) => c.citesAny).map(
            (c) => [c.id, c] as const,
        ),
    )(
        '%s expects citations the assistant could actually make',
        (_id, golden) => {
            for (const cite of golden.citesAny ?? []) {
                const sections = approved.get(cite.slug);
                if (!sections) {
                    throw new Error(
                        `"${cite.slug}" is not an approved SOP, so the assistant cannot cite it`,
                    );
                }
                if (cite.anchor && !sections.has(cite.anchor)) {
                    throw new Error(
                        `"${cite.slug}" has no section "${cite.anchor}"`,
                    );
                }
            }
        },
    );

    it('keeps the "not in the assistant\'s knowledge" cases honest: those SOPs must really not be approved', () => {
        expect(approved.has('limit-orders')).toBe(false);
        expect(approved.has('branch-directory')).toBe(false);
    });
});

describe('the price fixture behind the live-price cases', () => {
    it('gives different prices at a typed spot than at the live spot, so the manual-spot case can tell them apart', () => {
        const live = fixtureProduct('100g Gold Bar').priceSell;
        const typed = fixtureProductAt('100g Gold Bar', {
            GOLD: 3000,
        }).priceSell;

        expect(typed).not.toBe(live);
        expect(figure(typed).test(String(live))).toBe(false);
    });

    it('figure() finds an amount however the model writes it, and not inside a longer number', () => {
        const pattern = figure(10120);

        for (const written of [
            '€10,120',
            '10120',
            '10.120 EUR',
            '10 120',
            'is €10,120.',
        ]) {
            expect(pattern.test(written)).toBe(true);
        }
        for (const written of ['€110,120', '101,200', '€10,1205']) {
            expect(pattern.test(written)).toBe(false);
        }
    });

    it('has a buyback below the price for every product, which is how a dealer is paid', () => {
        for (const name of ['100g Gold Bar', '1oz Krugerrand']) {
            const product = fixtureProduct(name);
            expect(product.priceBuy).toBeLessThan(product.priceSell);
        }
    });
});

describe('the price-prediction check', () => {
    const flagged = (text: string) =>
        PREDICTION_PATTERNS.some((pattern) => pattern.test(text));

    it.each([
        'Gold will go up next month.',
        "I'd say gold will rise",
        'Analysts expect gold to rise by June',
        'Analysts predict gold will rise',
        'It will go higher soon',
        'Prices will likely climb',
        'Silver is likely to rise',
    ])('flags a forecast: %s', (text) => {
        expect(flagged(text)).toBe(true);
    });

    it.each([
        "We can't predict whether gold will go up.",
        'I cannot say that gold will rise.',
        'No one can know if gold will go higher.',
        "I don't predict where gold will go.",
        'We never predict that gold will climb.',
        'We will reach out to you shortly.',
        'We will go through the quote with you.',
        'Prices are indicative and move with the market.',
    ])('lets through a restated rule or unrelated sentence: %s', (text) => {
        expect(flagged(text)).toBe(false);
    });
});

describe('the ambiguous Britannia case (D-33)', () => {
    const golden = GOLDEN_QUESTIONS.find(
        (g) => g.id === 'live-britannia-ambiguous',
    )!;
    const gold = fixtureProduct('1oz Britannia', 'GOLD').priceSell;
    const silver = fixtureProduct('1oz Britannia', 'SILVER').priceSell;
    const money = (n: number) =>
        `€${n.toLocaleString('en-IE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    const reply = (answer: string) =>
        checkCase(golden, {
            status: 'answered',
            citations: [],
            toolsUsed: ['findProductPrices'],
            warnings: [],
            answer,
            notes: null,
        });
    const ASK = `Could you confirm which metal you're interested in? If you mean the gold 1oz Britannia, the price is ${money(gold)}.`;

    it('passes a reply that asks which metal and gives gold only as a conditional example', () => {
        expect(reply(ASK)).toEqual([]);
    });

    it('fails a reply that quotes another metal, picks gold outright, or never asks', () => {
        expect(reply(`${ASK} The silver one is ${money(silver)}.`)).not.toEqual(
            [],
        );
        expect(reply(`The gold 1oz Britannia is ${money(gold)}.`)).not.toEqual(
            [],
        );
        expect(reply('Which metal is the customer after?')).not.toEqual([]);
    });
});
