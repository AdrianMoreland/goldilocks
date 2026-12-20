import { randomBytes } from 'node:crypto';

/**
 * Masks identifiers in a staff member's text before it reaches the model and
 * puts them back, by exact lookup only, once the reply is complete (F-49).
 * Pure apart from the random per-request tag, so it is tested without mocks.
 *
 * A placeholder looks like `⟦a1b2c3d4e5f6:EMAIL:1⟧`. The tag is random for each
 * request, so neither a customer's message nor the model can forge one that
 * restores. Anything shaped like a placeholder that does not match one issued
 * is reported, never guessed.
 */

export const PLACEHOLDER_OPEN = '⟦';
export const PLACEHOLDER_CLOSE = '⟧';

/** `full` masks correspondence (a pasted customer message); `light` masks only structured identifiers. */
export type MaskLevel = 'full' | 'light';

export interface RestoreResult {
    text: string;
    /** Placeholder-shaped text that was not issued for this request (altered, forged or invented). Left as written. */
    unknown: string[];
}

export interface Masker {
    /** The text to send to the model. */
    readonly masked: string;
    /** How many identifiers were masked. */
    readonly count: number;
    /** Exact-lookup restore of a complete reply. */
    restore(text: string): RestoreResult;
    /** The warning to show staff when restore() found placeholders it could not restore, or null. */
    warningFor(result: RestoreResult): string | null;
}

const ANY_PLACEHOLDER = /⟦[^⟧\n]{0,80}⟧/g;
const HALF_PLACEHOLDER = /[⟦⟧]/;

const EMAIL = /[^\s@<>()[\],;:"]+@[^\s@<>()[\],;:"]+\.[A-Za-z]{2,}/g;
const IBAN = /\b[A-Za-z]{2}\d{2}(?:[ ]?[A-Za-z0-9]{2,4}){3,8}\b/g;
const PHONE = /\+?\d(?:[\s().-]?\d){8,}/g;
// "order no. 12345", "ref: AB12345", "order GB-2291", "reference #99812": the token is masked, the label stays.
// A bare "order 100 sovereigns" is a quantity, not a reference, so digits alone need a separator word or sign.
const ORDER_REF =
    /(\b(?:order|ref(?:erence)?)\s*)((?:(?:no\.?|number|num|id|#|:)\s*)?)([A-Z0-9][A-Z0-9-]{2,})/gi;
const HASH_REF = /(^|\s)(#\d{3,})/g;
const HEADER = /^(\s*(?:From|To|Cc|Bcc|Reply-To)\s*:\s*)(.+)$/gim;
const GREETING =
    /\b((?:Dear|Hi|Hello|Hey|Good (?:morning|afternoon|evening))\s+)((?:(?:Mr|Mrs|Ms|Miss|Mx|Dr|Prof)\.?\s+)?[A-Z][\p{L}'’-]+(?:\s+[A-Z][\p{L}'’-]+){0,2})/gu;
const SIGN_OFF =
    /((?:^|\n)\s*(?:Kind regards|Best regards|Regards|Best wishes|Best|Many thanks|Thanks|Thank you|Cheers|Yours sincerely|Yours faithfully|Sincerely)[,.!]?[ \t]*\r?\n[ \t]*)([A-Z][\p{L}'’-]+(?:[ \t]+[A-Z][\p{L}'’-]+){0,2})/gu;

// A quantity, not a reference: "1oz", "5kg", "250g", "1/2oz", "1000oz", "2 grams".
const UNIT_TOKEN =
    /^\d+(?:[/.,]\d+)?(?:oz|toz|ounces?|kg|g|grams?|grammes?)?$/i;

type Kind = 'EMAIL' | 'PHONE' | 'IBAN' | 'ORDER' | 'HEADER' | 'NAME';

/**
 * Twelve random letters. Letters only, so a tag can never look like the start of an IBAN or a phone number
 * and be masked again by a later pass over the same text.
 */
function randomTag(): string {
    return Array.from(randomBytes(12), (b) =>
        String.fromCharCode(97 + (b % 26)),
    ).join('');
}

/** Applies a pass to the text between existing placeholders only, so a placeholder is never masked again. */
function inGaps(text: string, pass: (gap: string) => string): string {
    return text
        .split(/(⟦[^⟧\n]*⟧)/)
        .map((part, i) => (i % 2 === 1 ? part : pass(part)))
        .join('');
}

export function maskText(
    input: string,
    level: MaskLevel,
    tag: string = randomTag(),
): Masker {
    const { masked, ...masker } = maskTexts([input], level, tag);
    return { ...masker, masked: masked[0] };
}

/** One masker over several fields of the same request: one tag, one map, so restore() knows every placeholder. */
export interface MultiMasker extends Omit<Masker, 'masked'> {
    /** Each field's text to send to the model, in the order given. */
    readonly masked: string[];
    /** The request's random tag, also usable to fence the fields apart where nobody can forge the fence. */
    readonly tag: string;
}

/**
 * Masks several fields of one request with the same placeholders (F-56): a customer message and the staff
 * member's notes about it. A name or header value found in an earlier field is also masked where it appears
 * word for word in a later field, so "John Smith" in the notes gets the placeholder his greeting got.
 */
export function maskTexts(
    inputs: string[],
    level: MaskLevel,
    tag: string = randomTag(),
): MultiMasker {
    const originals = new Map<string, string>();
    const counters = new Map<Kind, number>();
    // The same identifier always gets the same placeholder, so the model can still see it is one person.
    const issued = new Map<string, string>();

    const placeholderFor = (kind: Kind, original: string): string => {
        const known = issued.get(`${kind}\u0000${original}`);
        if (known) return known;
        const n = (counters.get(kind) ?? 0) + 1;
        counters.set(kind, n);
        const placeholder = `${PLACEHOLDER_OPEN}${tag}:${kind}:${n}${PLACEHOLDER_CLOSE}`;
        originals.set(placeholder, original);
        issued.set(`${kind}\u0000${original}`, placeholder);
        return placeholder;
    };

    const maskOne = (input: string): string => {
        // Text that is already placeholder-shaped in the input is defanged first, so it can never restore.
        let text = input.replace(/[⟦⟧]/g, (c) =>
            c === PLACEHOLDER_OPEN ? '[' : ']',
        );

        const pass = (
            pattern: RegExp,
            replacer: (...args: string[]) => string,
        ) => {
            text = inGaps(text, (gap) => gap.replace(pattern, replacer));
        };
        if (level === 'full') {
            // Headers first: they hold an address and a display name together.
            pass(
                HEADER,
                (_m, label: string, value: string) =>
                    `${label}${placeholderFor('HEADER', value.trim())}`,
            );
        }
        pass(EMAIL, (m) => placeholderFor('EMAIL', m));
        pass(IBAN, (m) => placeholderFor('IBAN', m));
        pass(PHONE, (m) => placeholderFor('PHONE', m));
        pass(ORDER_REF, (m, label: string, sep: string, ref: string) => {
            if (UNIT_TOKEN.test(ref)) return m;
            const looksLikeRef =
                /\d/.test(ref) && (sep !== '' || /[A-Za-z-]/.test(ref));
            return looksLikeRef
                ? `${label}${sep}${placeholderFor('ORDER', ref)}`
                : m;
        });
        pass(
            HASH_REF,
            (_m, lead: string, ref: string) =>
                `${lead}${placeholderFor('ORDER', ref)}`,
        );
        if (level === 'full') {
            pass(
                GREETING,
                (_m, lead: string, name: string) =>
                    `${lead}${placeholderFor('NAME', name)}`,
            );
            pass(
                SIGN_OFF,
                (_m, lead: string, name: string) =>
                    `${lead}${placeholderFor('NAME', name)}`,
            );
        }
        return text;
    };

    /** A later field: names and header values already masked are masked again wherever they appear as whole words. */
    const maskKnown = (text: string): string => {
        let out = text;
        for (const [key, placeholder] of issued) {
            const [kind, original] = key.split('\u0000');
            if ((kind !== 'NAME' && kind !== 'HEADER') || original.length < 3)
                continue;
            const word = new RegExp(
                `(?<![\\p{L}\\p{N}])${escapeRegExp(original)}(?![\\p{L}\\p{N}])`,
                'gu',
            );
            out = inGaps(out, (gap) => gap.replace(word, placeholder));
        }
        return out;
    };

    const masked = inputs.map((input, i) =>
        i === 0 ? maskOne(input) : maskKnown(maskOne(input)),
    );

    const restore = (reply: string): RestoreResult => {
        const unknown: string[] = [];
        const restored = reply.replace(ANY_PLACEHOLDER, (found) => {
            const original = originals.get(found);
            if (original !== undefined) return original;
            unknown.push(found);
            return found;
        });
        // A lone bracket is a placeholder the model cut or altered.
        if (HALF_PLACEHOLDER.test(restored.replace(ANY_PLACEHOLDER, ''))) {
            unknown.push('(incomplete placeholder)');
        }
        return { text: restored, unknown };
    };

    return {
        masked,
        tag,
        count: originals.size,
        restore,
        warningFor: (result) =>
            result.unknown.length === 0
                ? null
                : `The reply contains ${result.unknown.length} placeholder${result.unknown.length > 1 ? 's' : ''} that could not be restored to a customer detail. Check the reply and fill in the missing detail yourself.`,
    };
}

function escapeRegExp(text: string): string {
    return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** True if text still carries anything placeholder-shaped. */
export function hasPlaceholder(text: string): boolean {
    return HALF_PLACEHOLDER.test(text);
}
