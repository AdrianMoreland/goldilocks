import type { AiCitation, AiMode } from '@goldilocks/shared-types';
import { checkCitations } from './answer-interpreter';
import { hasStaffText } from './draft-checks';
import { NOTES_MARKER, type BuiltPrompt } from './prompt-builder';

export interface InterpretedDraft {
    /** The reply to send. Never contains wiki-style links: the customer must not see them. */
    message: string;
    /** Staff-only notes (what was understood, what to check), with validated citations. Null when the model wrote none. */
    notes: string | null;
    citations: AiCitation[];
}

const MARKER_LINE = new RegExp(
    `^[ \\t]*-{2,}[ \\t]*${NOTES_MARKER.replace(/-/g, '')}[ \\t]*-{2,}[ \\t]*$`,
    'im',
);
/** Where the notes begin when the model put the marker before the reply: a rule line, or a "Notes ..." heading. */
const NOTES_AFTER_REPLY = /^[ \t]*(?:-{3,}|notes\b[^\n]*:?)[ \t]*$/im;
const ANY_LINK = /[ \t]?\[\[[^\]]*\]\]/g;

const SUBJECT_AT_LINE_START = /^[ \t]*subject:/im;
/** The first greeting, at the start of a line or straight after a sentence ("... follows your notes. Hello, ..."). */
const GREETING =
    /(?:^|[.!?:])[ \t]*(?=(?:hello|hi|hey|dear|good (?:morning|afternoon|evening|day)|hola|buenos d[ií]as|buenas (?:tardes|noches)|estimad[oa]|bonjour|bonsoir|hallo|guten (?:morgen|tag|abend)|ciao|buongiorno|buonasera|olá|bom dia|boa tarde)(?:[\s,!.]|$))/im;
/** A line that says its text is for staff. "Notes for you" is not matched: it could be written to the customer. */
const STAFF_LABEL =
    /^[ \t]*[*#([]*[ \t]*(?:(?:staff|internal)[ \t]+notes?|notes?[ \t]+(?:for|to)[ \t]+(?:the[ \t]+)?(?:staff|colleagues?)(?:[ \t]+member)?)\b[ \t*)\]]*:?[ \t*]*/i;

/** A line about the draft itself ("Chat message below, then the notes for staff:", "Subject line not needed here."). Looked for before the greeting only. */
const ANNOUNCES_PARTS =
    /\bsubject-free\b|\bsubject line\b|\bdrafting\b|\bthen (?:the )?notes\b|\bnotes for (?:the )?(?:staff|you)\b/i;
/** A sign-off as the last line. An email needs it; a chat message never has one. */
const CLOSING_SIGN_OFF =
    /\n[ \t]*(?:kind|best|warm) regards[ \t]*[,.]?[ \t]*$/i;

/** Takes the email parts (Subject line, closing sign-off) off a WhatsApp reply. Nothing else in the text changes. */
function withoutEmailParts(message: string): string {
    const body = message
        .replace(/^subject:[^\n]*(?:\n|$)/i, '')
        .trim()
        .replace(CLOSING_SIGN_OFF, '')
        .trim();
    // Only a subject line was written: leave it, and the reply is warned about.
    return body || message;
}

interface SplitMessage {
    message: string;
    /** Staff text taken out of the message, as Markdown for the notes. */
    moved: string[];
}

const asNote = (text: string) =>
    `- Taken out of the reply: ${text.replace(/\s+/g, ' ').trim()}`;

/**
 * Takes text that is plainly for the staff member out of the reply, so that
 * what is copied is what the customer should read. Only whole passages move,
 * and only in three clear cases: anything before the email's Subject line, a
 * comment about the draft before the greeting, and a passage labelled as staff
 * notes. A mention in the middle of the reply stays, because removing it could
 * drop something the customer needs; checkDraftMessage warns about it instead.
 */
function takeOutStaffText(raw: string): SplitMessage {
    const moved: string[] = [];
    let text = raw.trim();

    // A label on its own line heads a list of notes: everything after it is for staff.
    const lines = text.split('\n');
    const heading = lines.findIndex(
        (line) =>
            STAFF_LABEL.test(line) && !line.replace(STAFF_LABEL, '').trim(),
    );
    if (heading > 0) {
        const rest = lines
            .slice(heading + 1)
            .join('\n')
            .trim();
        if (rest) moved.push(rest);
        text = lines.slice(0, heading).join('\n').trim();
    }

    const kept = text.split(/\n[ \t]*\n/).filter((paragraph) => {
        if (!STAFF_LABEL.test(paragraph)) return true;
        const note = paragraph.replace(STAFF_LABEL, '').trim();
        if (note) moved.push(asNote(note));
        return false;
    });
    text = kept.join('\n\n').trim();

    const subject = SUBJECT_AT_LINE_START.exec(text);
    const greeting = GREETING.exec(text);
    if (
        subject &&
        subject.index > 0 &&
        (!greeting || greeting.index > subject.index)
    ) {
        moved.unshift(asNote(text.slice(0, subject.index)));
        text = text.slice(subject.index).trim();
    }

    // The Subject line stays; only what stands between it and the greeting can be a comment.
    const subjectLine = /^subject:[^\n]*/i.exec(text)?.[0] ?? '';
    const body = text.slice(subjectLine.length);
    const start = GREETING.exec(body);
    if (start) {
        const from = start.index + start[0].length;
        const before = body.slice(0, from).trim();
        if (before && (hasStaffText(before) || ANNOUNCES_PARTS.test(before))) {
            moved.unshift(asNote(before));
            text = [subjectLine, body.slice(from).trim()]
                .filter(Boolean)
                .join('\n\n');
        }
    }

    // Never leave the staff member with nothing to send: then the reply stands as written, and is warned about.
    return text ? { message: text, moved } : { message: raw, moved: [] };
}

/**
 * Splits a drafted reply at the notes marker into the message to send and
 * the notes for the staff member. Citations are validated in the notes only;
 * any link the model leaked into the message itself is removed. Staff text
 * the model wrote inside the message is moved to the notes, never dropped.
 * A WhatsApp reply also loses an email Subject line and sign-off.
 */
export function interpretDraft(
    raw: string,
    prompt: BuiltPrompt,
    mode?: AiMode,
): InterpretedDraft {
    const text = raw.trim();
    const match = MARKER_LINE.exec(text);

    let messagePart = match ? text.slice(0, match.index) : text;
    let notesPart = match ? text.slice(match.index + match[0].length) : '';

    // The model sometimes writes the marker first and the reply after it. The reply is what follows, up to
    // a "---" line or a "Notes ..." heading; anything after that is the staff notes.
    if (match && !messagePart.trim() && notesPart.trim()) {
        const split = NOTES_AFTER_REPLY.exec(notesPart);
        // No separator means the text is notes only, so there is still no reply to send.
        if (split && notesPart.slice(0, split.index).trim()) {
            messagePart = notesPart.slice(0, split.index);
            notesPart = notesPart.slice(split.index + split[0].length);
        }
    }

    const split = takeOutStaffText(messagePart);
    const cleanedMessage = split.message
        .replace(ANY_LINK, '')
        .replace(/[ \t]+([.,;:!?])/g, '$1')
        .trim();
    const message =
        mode === 'whatsapp'
            ? withoutEmailParts(cleanedMessage)
            : cleanedMessage;

    const trimmedNotes = [...split.moved, notesPart.trim()]
        .filter(Boolean)
        .join('\n');
    if (!trimmedNotes) return { message, notes: null, citations: [] };

    const { cleaned, citations } = checkCitations(trimmedNotes, prompt);
    return { message, notes: cleaned || null, citations };
}
