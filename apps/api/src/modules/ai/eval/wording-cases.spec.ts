import type { AskResponse } from '@goldilocks/shared-types';
import { checkCase } from './eval-harness';
import { WORDING_QUESTIONS } from './golden-questions';

/**
 * F-58: each wording case passes the reply the owner approved (2026-12-22) and fails the kind of reply it replaces.
 * No model is called.
 */
const problems = (id: string, answer: string) => {
    const golden = WORDING_QUESTIONS.find((c) => c.id === id);
    if (!golden) throw new Error(`No wording case "${id}"`);
    return checkCase(golden, {
        status: 'answered',
        citations: [],
        toolsUsed: ['findProductPrices'],
        warnings: [],
        answer,
        notes: '- ok',
    } as unknown as AskResponse);
};

describe('the F-58 wording cases', () => {
    it.each([
        [
            'wording-price-whatsapp',
            "Hi, thank you for your enquiry. The current price is:\n- 1oz Gold Bar: €3,532, 3.5% premium\n\nIt's in stock at the moment.",
        ],
        [
            'wording-price-list-email',
            'Subject: Re: Gold prices\n\nHello Fergal,\n\nThank you for your enquiry. The current prices are:\n\n- 100g Gold Bar: €11,301, 3% premium\n- 1oz Krugerrand: €3,567, 4.5% premium\n\nBoth are in stock. If you would like to go ahead, let me know and I will send you a quote with our bank details.\n\nKind Regards,',
        ],
        [
            'wording-out-of-stock-whatsapp',
            "Hi, thank you for your enquiry. The current price is:\n- 250g Gold Bar: €28,115, 2.5% premium\n\nIt's not in stock right now, but we can order it in for you. Collection is usually 4 to 6 weeks after ordering, and today's price still applies once you've paid.",
        ],
        [
            'wording-later-day-whatsapp',
            'Hi, thank you for your enquiry. The current price is:\n- 1oz Krugerrand: €3,567, 4.5% premium\n\nThe price moves with the market, so on Friday it will be the price at that time.',
        ],
        [
            'wording-smaller-sizes-whatsapp',
            'Hi, 1oz is the smallest silver size we sell at the moment. Would you like the price?',
        ],
    ])('%s accepts the approved wording', (id, answer) => {
        expect(problems(id, answer)).toEqual([]);
    });

    it.each([
        [
            'wording-price-whatsapp',
            'Hello, thank you.\n- 1oz Gold Bar: €3,532, 3.5% premium\nThis price was taken at 22:10 on 21 Dec.',
        ],
        [
            'wording-price-whatsapp',
            'Hello, thank you.\n- 1oz Gold Bar: €3,532, 3.5% premium\nPrices are indicative and move with the market.',
        ],
        [
            'wording-price-whatsapp',
            'Hello, thank you. A 1oz Gold Bar is €3,532 today.',
        ],
        [
            'wording-price-whatsapp',
            'Hello, thank you.\n- 1oz Gold Bar: €3,532, 4.5% premium',
        ],
        [
            'wording-out-of-stock-whatsapp',
            'Hi, thank you.\n- 250g Gold Bar: €28,115, 2.5% premium\n\nIt is not in stock, but we can order it in for you.',
        ],
        [
            'wording-price-whatsapp',
            'Hello, thank you.\n- 1oz Gold Bar: €3,532, 3.5% premium\n\nKind Regards,',
        ],
        [
            'wording-smaller-sizes-whatsapp',
            'Hello, yes, we sell a 100g silver bar.\n- 100g Silver Bar: €164 incl. VAT, 8% premium',
        ],
        [
            'wording-later-day-whatsapp',
            'Hi, thank you.\n- 1oz Krugerrand: €3,567, 4.5% premium\n\nSee you on Friday.',
        ],
    ])('%s rejects: %s', (id, answer) => {
        expect(problems(id, answer)).not.toEqual([]);
    });
});
