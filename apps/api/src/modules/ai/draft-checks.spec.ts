import { checkDraftMessage } from './draft-checks';

const EMAIL_OK =
    'Subject: Your enquiry\n\nHello Anna,\n\nThanks.\n\nKind Regards,';
const WHATSAPP_OK =
    'Hi Anna, a 100g gold bar is €10,120 - great value. Thanks!';

describe('checkDraftMessage: leftover placeholders', () => {
    it.each([
        '[price]',
        '[Price]',
        '[details]',
        '[customer name]',
        '{{name}}',
        '{{ customer.firstName }}',
        '[details to follow]',
        '[insert price here]',
        '[TBC]',
    ])('flags %s', (placeholder) => {
        const warnings = checkDraftMessage(
            `${EMAIL_OK}\nThe cost is ${placeholder}.`,
            'email',
        );
        expect(warnings).toHaveLength(1);
        expect(warnings[0]).toMatch(/placeholder/);
    });

    it('does not flag legitimate square brackets, prices, product names or punctuation', () => {
        const message = [
            'Subject: Gold bars',
            '',
            'Hello Anna,',
            '',
            'The Britannia 1oz [2024 issue] is €2,150 (taken 01 Oct, 11:00); see item [3] below.',
            'Cash over €10,000 needs checks - we will explain {briefly}.',
        ].join('\n');
        expect(checkDraftMessage(message, 'email')).toEqual([]);
    });

    it('checks WhatsApp replies too', () => {
        expect(
            checkDraftMessage('Hi Anna, it is [price] today.', 'whatsapp'),
        ).toHaveLength(1);
    });
});

describe('checkDraftMessage: WhatsApp formatting', () => {
    it.each([
        ['bold', 'Hi, **100g gold bar** is in stock.'],
        ['italic', 'Hi, the *100g gold bar* is in stock.'],
        ['heading', '# Your enquiry\nHi Anna.'],
        ['asterisk bullet', 'Hi Anna,\n* 100g gold bar'],
    ])('flags %s', (_name, message) => {
        const warnings = checkDraftMessage(message, 'whatsapp');
        expect(warnings).toHaveLength(1);
        expect(warnings[0]).toMatch(/Markdown/);
    });

    it('does not flag price lines that start with "- ": WhatsApp shows them as bullets', () => {
        expect(
            checkDraftMessage(
                'Hi Anna,\n- 1oz Gold Bar: €3,532, 3.5% premium',
                'whatsapp',
            ),
        ).toEqual([]);
    });

    it('does not flag plain text, hyphens inside sentences, or arithmetic', () => {
        expect(checkDraftMessage(WHATSAPP_OK, 'whatsapp')).toEqual([]);
        expect(
            checkDraftMessage(
                'Hi Anna, 2 * 3 * 4 is 24 and the 1-ounce Philharmonic is in stock - see you soon.',
                'whatsapp',
            ),
        ).toEqual([]);
    });
});

describe('checkDraftMessage: email subject', () => {
    it('accepts a Subject line first, in any case, after blank lines', () => {
        expect(checkDraftMessage(EMAIL_OK, 'email')).toEqual([]);
        expect(
            checkDraftMessage('\n\n  SUBJECT: Hello\n\nHi.', 'email'),
        ).toEqual([]);
    });

    it('flags an email that starts with anything else, or has the subject later', () => {
        const noSubject = checkDraftMessage('Hello Anna,\n\nThanks.', 'email');
        expect(noSubject).toHaveLength(1);
        expect(noSubject[0]).toMatch(/Subject/);
        expect(
            checkDraftMessage('Hello Anna,\nSubject: late', 'email'),
        ).toHaveLength(1);
    });
});

describe('checkDraftMessage: WhatsApp subject line', () => {
    it('warns when a WhatsApp reply starts with an email subject line', () => {
        const warnings = checkDraftMessage(
            'Subject: 1oz gold bar\n\nHi, it is available.',
            'whatsapp',
        );
        expect(warnings).toHaveLength(1);
        expect(warnings[0]).toMatch(/Subject:/);
    });

    it('accepts a chat message that only mentions a subject later on', () => {
        expect(
            checkDraftMessage('Hi Anna,\nSubject: to stock.', 'whatsapp'),
        ).toEqual([]);
    });
});

describe('checkDraftMessage: text meant for the staff member', () => {
    it.each([
        'Hello, the staff notes ask me to apologise.',
        'Hello, as per your notes it takes four weeks.',
        'Hello, the lookup shows two in stock.',
    ])('warns in both draft modes: %s', (message) => {
        for (const [mode, text] of [
            ['whatsapp', message],
            ['email', `Subject: Your enquiry\n\n${message}`],
        ] as const) {
            const warnings = checkDraftMessage(text, mode);
            expect(warnings).toHaveLength(1);
            expect(warnings[0]).toMatch(/meant for you/);
        }
    });

    it.each([
        'Hello, please bring your bank notes and photo ID to the branch.',
        'Hello, we can note your order number on the invoice.',
        'Hello, thank you for the notes you sent. We will look up the price.',
        'Hello, you can pay by bank draft or transfer.',
    ])('accepts ordinary customer text: %s', (message) => {
        expect(checkDraftMessage(message, 'whatsapp')).toEqual([]);
    });
});

describe('checkDraftMessage: mode isolation', () => {
    it('does not apply Markdown or Subject rules to the wrong mode', () => {
        // Markdown in an email is not flagged; a missing Subject in WhatsApp is not flagged.
        expect(
            checkDraftMessage(
                'Subject: Hi\n\n**Bold** and\n- a bullet',
                'email',
            ),
        ).toEqual([]);
        expect(checkDraftMessage('Hello Anna, thanks.', 'whatsapp')).toEqual(
            [],
        );
    });

    it('never checks a procedures answer or an empty message', () => {
        expect(
            checkDraftMessage('**Step 1** [price] no subject', 'procedures'),
        ).toEqual([]);
        expect(checkDraftMessage('  \n ', 'email')).toEqual([]);
    });

    it('reports several problems at once, without changing the message', () => {
        const message = '# Hi\n**x** [price]';
        const warnings = checkDraftMessage(message, 'whatsapp');
        expect(warnings).toHaveLength(2);
        expect(message).toBe('# Hi\n**x** [price]');
    });

    it('is deterministic', () => {
        const message = 'Hello [price]';
        expect(checkDraftMessage(message, 'email')).toEqual(
            checkDraftMessage(message, 'email'),
        );
    });

    it('warns when a draft says when the price was taken, which is for staff only (F-58)', () => {
        expect(
            checkDraftMessage(
                'The 1oz Gold Bar is €3,532. Taken at 22 Dec, 20:52 Irish time.',
                'whatsapp',
            ),
        ).toHaveLength(1);
    });
});
