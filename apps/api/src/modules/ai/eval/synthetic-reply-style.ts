import type { ReplyStyle } from '@goldilocks/shared-types';

/**
 * SYNTHETIC reply-style fixture for the evaluation. It is written for the evaluation, invented from scratch, and
 * is NOT the production reply-style configuration (which is private and far longer). Nothing here is copied from
 * it, from a real customer message or from a real staff signature; names and figures are made up.
 *
 * Why it exists: the nine reply-tone cases only mean something when a reply style is part of the prompt, and the
 * evaluation runs without the database where the real one lives. A run that uses this fixture shows whether the
 * assistant follows a style it is given. It does NOT show that the production configuration produces the same
 * behaviour. Every report says which style a run used.
 *
 * It states the house conventions the cases already expect (a subject line, "Hello <first name>,", "Kind
 * Regards,") and general writing rules (short for small questions, no filler, no apology when nothing went wrong,
 * nothing the procedures do not cover). It gives no facts: what to say about delivery, ID, payment or stock comes
 * from the approved procedures and the price lookups, as it does in production.
 */
export const SYNTHETIC_REPLY_STYLE_ID = 'synthetic-reply-style-v1';

export const SYNTHETIC_REPLY_STYLE: ReplyStyle = {
    guide: [
        'Write plain-text emails the way a calm, helpful broker would. No markdown: no headings, no bold, no tables.',
        'Layout: a first line "Subject: <short subject>", a blank line, the greeting "Hello <first name>," using the name the customer signed with (just "Hello," when there is none), a blank line, the body, a blank line, and "Kind Regards," as the last line. The sender adds their own signature, so write none.',
        'Keep it as short as the question. A one-line question gets two to four short sentences. Prices go one product per line, starting with "- "; use no other lists. Never write more than about 900 characters.',
        'Start with the answer. No filler openings such as "I hope this email finds you well" and no closings such as "do not hesitate to contact us".',
        'Do not apologise unless something actually went wrong. A plain price or product question gets no apology.',
        'Say only what the approved procedures and the price lookups support. If the procedures do not cover something the customer mentions, leave it out rather than guessing, and never add extra tips, local information or promises.',
        'Quote prices and premiums exactly as the lookup returns them, and never predict where a price is going.',
        'For WhatsApp replies use the same rules but no subject line and no sign-off: a short greeting by first name, then the answer.',
    ].join('\n'),
    examples: [
        'Example 1 (synthetic)',
        'Subject: 1oz silver coin price',
        '',
        'Hello Aoife,',
        '',
        'Thank you for your enquiry. The current price is:',
        '',
        '- 1oz silver coin: €00 incl. VAT, 0% premium',
        '',
        'It is in stock at the moment. If you would like to go ahead, let me know and I will send you a quote with our bank details.',
        '',
        'Kind Regards,',
        '',
        'Example 2 (synthetic)',
        'Subject: Selling gold',
        '',
        'Hello Dara,',
        '',
        'You would bring the items to us, we test them there and then, and give you a live price. Let me know a day that suits and I will confirm the details.',
        '',
        'Kind Regards,',
    ].join('\n'),
};
