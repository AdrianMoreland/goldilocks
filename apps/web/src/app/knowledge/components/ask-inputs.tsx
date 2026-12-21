import { useEffect, useRef, type Ref } from 'react';
import { AI_STAFF_NOTES_MAX_LENGTH, aiInputLimit, type AiMode } from '@goldilocks/shared-types';
import { cn } from '@/lib/utils';

export const CUSTOMER_MESSAGE_LABEL = 'Customer message';
export const STAFF_NOTES_LABEL = 'Employee notes / instructions';
export const STAFF_NOTES_PLACEHOLDER =
    'Add any instructions or context for the reply. For example, stock availability, ordering timeframe, payment procedure or anything else the customer needs to know.';

const isDraftMode = (mode: AiMode) => mode !== 'procedures';

interface AskInputsProps {
    mode: AiMode;
    question: string;
    notes: string;
    onQuestion: (value: string) => void;
    onNotes: (value: string) => void;
    onSubmit: () => void;
    /** The question box's placeholder (each entry point words its own for a procedures question). */
    placeholder: string;
    /** The docked panel is narrower; the page has room for a taller message box. */
    variant: 'page' | 'dock';
    inputRef?: Ref<HTMLTextAreaElement>;
}

const FIELD =
    'field-sizing-content overflow-y-auto overscroll-contain dark:bg-input/30 border-input placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-ring/50 w-full resize-none rounded-md border px-3 py-2 text-base shadow-xs outline-none focus-visible:ring-[3px] md:text-sm';

/**
 * Each box grows with its text up to a fixed height and then scrolls inside, like a chat composer, so a long paste
 * never pushes the reply off the screen. Phones get lower limits: two boxes must fit there with the keyboard open.
 */
const MESSAGE_HEIGHT = {
    question: { page: 'min-h-10 max-h-28 md:max-h-40', dock: 'min-h-16 max-h-28 md:max-h-40' },
    draft: { page: 'min-h-16 max-h-28 md:min-h-28 md:max-h-56', dock: 'min-h-16 max-h-28 md:min-h-40 md:max-h-56' },
};
const NOTES_HEIGHT = 'min-h-11 max-h-20 md:min-h-16 md:max-h-32';

/**
 * The text boxes of an ask, shared by the Assistant page and the docked panel. A procedures question is one box. An
 * Email or WhatsApp draft is two labelled boxes: the customer's message (what the reply answers) and the staff
 * member's notes (instructions for the reply, never sent to the customer), styled apart so they are not confused.
 */
export function AskInputs({ mode, question, notes, onQuestion, onNotes, onSubmit, placeholder, variant, inputRef }: AskInputsProps) {
    const isDraft = isDraftMode(mode);
    const boxesRef = useRef<HTMLDivElement>(null);
    // Emptied after sending, a box that was scrolled would show the middle of its placeholder: start at the top again.
    useEffect(() => {
        for (const box of boxesRef.current?.querySelectorAll('textarea') ?? []) {
            if (!box.value) box.scrollTop = 0;
        }
    }, [question, notes]);

    // A question: Enter sends, Shift+Enter adds a line. A pasted message is several lines, so Enter adds a line and Ctrl/Cmd+Enter sends.
    const onKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
        if (event.key !== 'Enter') return;
        const send = isDraft ? event.ctrlKey || event.metaKey : !event.shiftKey;
        if (send) {
            event.preventDefault();
            onSubmit();
        }
    };
    // Rows only matter where the browser cannot size a box to its text: it then keeps this height and scrolls.
    const messageRows = isDraft || variant === 'dock' ? 2 : 1;

    return (
        <div ref={boxesRef} className="flex min-w-0 flex-1 flex-col gap-2">
            <div className="space-y-1">
                {isDraft && (
                    <label htmlFor={`ask-message-${variant}`} className="text-muted-foreground block text-xs font-medium">
                        {CUSTOMER_MESSAGE_LABEL}
                    </label>
                )}
                <textarea
                    id={`ask-message-${variant}`}
                    ref={inputRef}
                    value={question}
                    onChange={(event) => onQuestion(event.target.value)}
                    onKeyDown={onKeyDown}
                    rows={messageRows}
                    maxLength={aiInputLimit(mode)}
                    placeholder={placeholder}
                    aria-label={isDraft ? undefined : 'Your question'}
                    className={cn(FIELD, 'bg-transparent', MESSAGE_HEIGHT[isDraft ? 'draft' : 'question'][variant])}
                />
            </div>
            {isDraft && (
                <div className="space-y-1">
                    <div className="flex items-baseline justify-between gap-2">
                        <label htmlFor={`ask-notes-${variant}`} className="text-muted-foreground block text-xs font-medium">
                            {STAFF_NOTES_LABEL}
                        </label>
                        <span className="text-muted-foreground text-xs">Optional · not sent to the customer</span>
                    </div>
                    <textarea
                        id={`ask-notes-${variant}`}
                        value={notes}
                        onChange={(event) => onNotes(event.target.value)}
                        onKeyDown={onKeyDown}
                        rows={2}
                        maxLength={AI_STAFF_NOTES_MAX_LENGTH}
                        placeholder={STAFF_NOTES_PLACEHOLDER}
                        className={cn(FIELD, 'bg-muted/40 border-dashed', NOTES_HEIGHT)}
                    />
                </div>
            )}
        </div>
    );
}
