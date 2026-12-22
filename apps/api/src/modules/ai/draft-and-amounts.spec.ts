import type { KbDocument } from '@goldilocks/shared-types';
import { findUnverifiedAmounts, numbersIn, parseAmount } from './amount-check';
import { interpretDraft } from './draft-interpreter';
import { buildPrompt, modeInstructions, NOTES_MARKER } from './prompt-builder';
import { collectFacts } from './tools/tool-facts';

const doc = (slug: string, markdown: string): KbDocument => ({
    slug,
    title: `Title of ${slug}`,
    category: 'sales',
    jurisdiction: 'IE',
    owner: 'Adrian',
    status: 'approved',
    visibility: 'ie_only',
    version: 1,
    contentUpdatedOn: '2026-09-30',
    updatedAt: '2026-09-30T00:00:00.000Z',
    markdown,
});

const PROMPT = buildPrompt([
    doc(
        'payment',
        '## Accepted payment methods\nCash over €10,000 needs checks.',
    ),
]);

describe('interpretDraft', () => {
    const draft = `Subject: Your enquiry

Hello Anna,

A 100g gold bar is €10,120 [[payment#accepted-payment-methods]].

Kind regards,
${NOTES_MARKER}
- Customer wants a price for a 100g gold bar.
- Cash over €10,000 needs checks [[payment#accepted-payment-methods]] and [[made-up#nothing]].`;

    it('splits the message to send from the staff notes', () => {
        const result = interpretDraft(draft, PROMPT);

        expect(result.message.startsWith('Subject: Your enquiry')).toBe(true);
        expect(result.message).toContain('Kind regards,');
        expect(result.message).not.toContain('Customer wants a price');
        expect(result.notes).toContain('Customer wants a price');
    });

    it('keeps the reply when the model writes the notes marker before it', () => {
        const flipped = `${NOTES_MARKER}
Subject: Gold prices

Hello Sean,

A 100g gold bar is €10,120.

Kind Regards,

---

Notes for staff:
- Customer wants a price [[payment#accepted-payment-methods]].`;
        const result = interpretDraft(flipped, PROMPT);

        expect(result.message.startsWith('Subject: Gold prices')).toBe(true);
        expect(result.message).toContain('Kind Regards,');
        expect(result.message).not.toContain('Customer wants a price');
        expect(result.notes).toContain('Customer wants a price');
        expect(result.citations).toHaveLength(1);
    });

    describe('a WhatsApp reply', () => {
        const emailShaped = `Subject: 1oz gold bar price\n\nHi, the current price is:\n- 1oz Gold Bar: €3,532, 3.5% premium\n\nIt's in stock at the moment.\n\nKind Regards,\n${NOTES_MARKER}\n- Check the price.`;
        const chat =
            "Hi, the current price is:\n- 1oz Gold Bar: €3,532, 3.5% premium\n\nIt's in stock at the moment.";

        it('loses an email subject line and sign-off, and nothing else', () => {
            const result = interpretDraft(emailShaped, PROMPT, 'whatsapp');
            expect(result.message).toBe(chat);
            expect(result.notes).toBe('- Check the price.');
        });

        it('is left alone when it is already a chat message', () => {
            expect(interpretDraft(chat, PROMPT, 'whatsapp').message).toBe(chat);
            const regards = 'Hi, John sends his regards, and so do we.';
            expect(interpretDraft(regards, PROMPT, 'whatsapp').message).toBe(
                regards,
            );
        });

        it('keeps both parts in an email', () => {
            const { message } = interpretDraft(emailShaped, PROMPT, 'email');
            expect(message).toMatch(/^Subject: 1oz gold bar price/);
            expect(message).toMatch(/Kind Regards,$/);
        });

        it.each([
            'Subject-free chat message, then notes for staff:',
            'Subject-free chat message below, then the notes for you.',
            'Subject line not needed here; this is a chat message.',
            'Subject line not needed here. Drafting the chat reply:',
        ])('moves "%s" to the staff notes', (line) => {
            const result = interpretDraft(
                `${line}\n\n${chat}`,
                PROMPT,
                'whatsapp',
            );
            expect(result.message).toBe(chat);
            expect(result.notes).toContain('Taken out of the reply');
        });
    });

    it('removes any wiki link that leaked into the message, because the customer must never see one', () => {
        const { message } = interpretDraft(draft, PROMPT);

        expect(message).not.toContain('[[');
        expect(message).toContain('A 100g gold bar is €10,120.');
    });

    it('keeps real citations from the notes, and strips invented ones', () => {
        const { citations, notes } = interpretDraft(draft, PROMPT);

        expect(citations).toEqual([
            {
                slug: 'payment',
                anchor: 'accepted-payment-methods',
                title: 'Title of payment',
                heading: 'Accepted payment methods',
            },
        ]);
        expect(notes).not.toContain('made-up');
    });

    it('treats a reply with no marker as all message, without notes', () => {
        const result = interpretDraft(
            'Hello Anna, thanks for your email.',
            PROMPT,
        );

        expect(result).toEqual({
            message: 'Hello Anna, thanks for your email.',
            notes: null,
            citations: [],
        });
    });

    it('accepts the marker with stray spacing or dashes', () => {
        const result = interpretDraft('Hi.\n --- NOTES ---\n- a note', PROMPT);

        expect(result.message).toBe('Hi.');
        expect(result.notes).toBe('- a note');
    });
});

describe('interpretDraft: staff text the model wrote inside the message', () => {
    const COMMENT =
        'Subject-free WhatsApp draft below. The lookup shows the Krugerrand as in stock, but your notes say it is not, so the message follows your notes.';
    const REPLY = 'Hello, two coins are €7134.\n\nThey take about four weeks.';

    it.each([
        ['on its own paragraph', `${COMMENT}\n\n${REPLY}`],
        ['on the line above', `${COMMENT}\n${REPLY}`],
        ['on the same line as the greeting', `${COMMENT} ${REPLY}`],
    ])('moves a comment before the greeting to the notes (%s)', (_, text) => {
        const result = interpretDraft(
            `${text}\n${NOTES_MARKER}\n- Customer wants two coins.`,
            PROMPT,
        );

        expect(result.message).toBe(REPLY);
        expect(result.notes).toBe(
            `- Taken out of the reply: ${COMMENT}\n- Customer wants two coins.`,
        );
    });

    it('moves it when the model wrote no notes of its own', () => {
        const result = interpretDraft(`${COMMENT}\n\n${REPLY}`, PROMPT);

        expect(result.message).toBe(REPLY);
        expect(result.notes).toContain('The lookup shows the Krugerrand');
    });

    it('starts an email at its Subject line, and keeps that line when the comment follows it', () => {
        const email = 'Subject: Your enquiry\n\nDear Anna,\n\nYes.';

        const before = interpretDraft(`Here is the reply:\n\n${email}`, PROMPT);
        expect(before.message).toBe(email);
        expect(before.notes).toBe(
            '- Taken out of the reply: Here is the reply:',
        );

        const after = interpretDraft(
            `Subject: Your enquiry\n\nThis follows your notes.\n\nDear Anna,\n\nYes.`,
            PROMPT,
        );
        expect(after.message).toBe(email);
        expect(after.notes).toContain('This follows your notes.');
    });

    it('moves passages labelled as staff notes, with their citations', () => {
        const paragraph = interpretDraft(
            `Hello Anna, yes.\n\n(Note for staff: check the fee [[payment#accepted-payment-methods]].)\n\nSee you soon.`,
            PROMPT,
        );
        expect(paragraph.message).toBe('Hello Anna, yes.\n\nSee you soon.');
        expect(paragraph.notes).toContain('check the fee');
        expect(paragraph.citations).toHaveLength(1);

        const heading = interpretDraft(
            'Hello Anna, yes.\n\n**Staff notes:**\n\n- Wants a price.\n- Check the fee.',
            PROMPT,
        );
        expect(heading.message).toBe('Hello Anna, yes.');
        expect(heading.notes).toBe('- Wants a price.\n- Check the fee.');
    });

    it.each([
        'Hello, as per your notes it takes four weeks.',
        'Thank you for your message. Hi again from the team.',
        'Hello, thank you for the notes you sent.\n\nNotes and coins can be paid in at the branch.',
        'Staff notes: nothing to send.',
    ])(
        'leaves a reply alone when moving could lose customer text: %s',
        (text) => {
            expect(interpretDraft(text, PROMPT)).toEqual({
                message: text,
                notes: null,
                citations: [],
            });
        },
    );
});

describe('modeInstructions', () => {
    it('tells the model how to split a drafted reply, and that the email must not carry citations', () => {
        for (const mode of ['email', 'whatsapp'] as const) {
            expect(modeInstructions(mode)).toContain(NOTES_MARKER);
            expect(modeInstructions(mode)).toMatch(/No citations/);
            expect(modeInstructions(mode)).toContain('findProductPrices');
        }
        expect(modeInstructions('email')).toMatch(/Subject:/);
        expect(modeInstructions('email')).toContain('"Kind Regards,"');
        expect(modeInstructions('email')).not.toContain('[Your name]');
        expect(modeInstructions('email')).not.toContain('Merrion Gold');
        expect(modeInstructions('whatsapp')).toMatch(/no subject line/i);
    });
});

describe('parseAmount', () => {
    it.each([
        ['10120', 10120],
        ['10,120', 10120],
        ['10.120', 10120],
        ['10,120.50', 10120.5],
        ['10.120,50', 10120.5],
        ['10,5', 10.5],
        ['3.5', 3.5],
        ['1,234,567', 1234567],
    ])('reads %s as %d', (raw, expected) => {
        expect(parseAmount(raw)).toBe(expected);
    });
});

describe('findUnverifiedAmounts', () => {
    const allowed = new Set([10120, 9780, 3090.5]);

    it('accepts amounts that came from a lookup, in any common spelling', () => {
        expect(
            findUnverifiedAmounts(
                'Price €10,120, buyback 9.780 EUR, or 3090.50 euros.',
                allowed,
            ),
        ).toEqual([]);
    });

    it('reports an amount nobody supplied', () => {
        expect(
            findUnverifiedAmounts('The price is €10,500 today.', allowed),
        ).toEqual(['€10,500']);
    });

    it('reports a total the model worked out itself, which is what the tool totals are for', () => {
        expect(
            findUnverifiedAmounts('Three bars come to €30,360.', allowed),
        ).toEqual(['€30,360']);
    });

    it('ignores numbers that are not money, such as weights and percentages', () => {
        expect(
            findUnverifiedAmounts(
                'A 100g bar plus a 2% handling fee.',
                allowed,
            ),
        ).toEqual([]);
    });

    it('reports each wrong amount once', () => {
        expect(
            findUnverifiedAmounts('€1,111 and again €1,111.', allowed),
        ).toEqual(['€1,111']);
    });
});

describe('numbersIn', () => {
    it('collects every number in the text', () => {
        expect(numbersIn('Pay €10,000 or 50,000.50 within 15 days')).toEqual(
            new Set([10000, 50000.5, 15]),
        );
    });
});

describe('collectFacts', () => {
    it('gathers every figure a lookup returned, however deeply nested', () => {
        const facts = collectFacts([
            {
                products: [{ price: 10120, buyback: 9780 }],
                spot: [{ eurPerTroyOunce: 3000, mayBeOutOfDate: false }],
            },
        ]);

        expect(facts.numbers.sort()).toEqual([3000, 9780, 10120].sort());
        expect(facts.mayBeOutOfDate).toBe(false);
    });

    it('notices a spot that may be out of date, and when it was taken', () => {
        const facts = collectFacts([
            {
                spot: [
                    { mayBeOutOfDate: true, asOfIrishTime: '01 Oct, 09:00' },
                ],
            },
        ]);

        expect(facts).toMatchObject({
            mayBeOutOfDate: true,
            asOfIrishTime: '01 Oct, 09:00',
        });
    });
});
