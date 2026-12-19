/**
 * Error text that is safe to write to the application logs (Railway keeps them). Database, validation and vendor
 * errors can echo the values they were given: a Prisma "Invalid invocation" message prints the data it tried to write
 * (for the question log, the logged question), a Zod error prints what it received, and a model vendor's error can
 * quote part of the request. Logs must never carry customer correspondence, drafts or personal details, so only the
 * error's kind, code and the first line of its message are kept, with contact details and long quoted text removed.
 */
const MAX = 240;

const REDACTIONS: [RegExp, string][] = [
    [/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[email]'],
    // IBANs: two letters, two check digits, then 10-30 letters/digits, spaces allowed.
    [/\b[A-Z]{2}\d{2}(?:[ ]?[A-Z0-9]){10,30}\b/g, '[iban]'],
    // Phone numbers, order and card numbers: 7 or more digits, spaces, dashes or dots between them allowed.
    [/\+?\d(?:[\s.-]?\d){6,}/g, '[number]'],
    // Anything quoted at length is content, not an error description.
    [/(["'`])[^"'`\n]{40,}\1/g, '"[text]"'],
];

/** One short, redacted line describing an error, for a log message. */
export function safeErrorText(error: unknown): string {
    const name =
        error instanceof Error
            ? error.name
            : typeof error === 'string'
              ? 'Error'
              : typeof error;
    const raw =
        error instanceof Error
            ? error.message
            : typeof error === 'string'
              ? error
              : '';
    const code = codeOf(error);
    return `${name}${code ? ` ${code}` : ''}${raw ? `: ${safeLine(raw)}` : ''}`;
}

/** The first non-empty line of some text, with personal details and long quotes removed, truncated. */
export function safeLine(text: string): string {
    // A vendor's JSON error body arrives on one line, its own line breaks escaped as \n: those count too.
    const first =
        text
            .split(/\n|\\n/)
            .map((l) => l.trim())
            .find((l) => l.length > 0) ?? '';
    const clean = REDACTIONS.reduce((t, [re, to]) => t.replace(re, to), first);
    return clean.length > MAX ? `${clean.slice(0, MAX)}…` : clean;
}

/** A short error code when the error carries one (Prisma `P2002`, Node `ECONNRESET`), else null. */
function codeOf(error: unknown): string | null {
    if (typeof error !== 'object' || error === null) return null;
    const code = (error as { code?: unknown }).code;
    return typeof code === 'string' && /^[A-Z0-9_]{2,20}$/i.test(code)
        ? code
        : null;
}

/** The code locations of an error's stack (no message), for an unexpected failure; empty when there is none. */
export function stackFrames(error: unknown, max = 6): string {
    if (!(error instanceof Error) || !error.stack) return '';
    const frames = error.stack
        .split('\n')
        .filter((l) => /^\s+at /.test(l))
        .slice(0, max);
    return frames.length ? `\n${frames.join('\n')}` : '';
}
