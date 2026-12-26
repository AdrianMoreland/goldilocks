import { features, preview } from '@/config/features';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
    CircleCheck,
    ArrowUp,
    BadgeCheck,
    BookOpen,
    CircleHelp,
    Coins,
    ThumbsDown,
    ThumbsUp,
    Loader2,
    Mail,
    MessageCircle,
    Sparkles,
    Trash2,
    TriangleAlert,
    X,
    type LucideIcon,
} from 'lucide-react';
import { aiInputLimit, kbArticlePath, type AiAnswerStatus, type AiCitation, type AiMode, type AskResponse } from '@goldilocks/shared-types';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DockedPanel, RIGHT_PANEL_WIDTH } from '@/components/docked-panel';
import { useAssistantDock } from '@/contexts/docks-context';
import { type Exchange } from '@/hooks/use-ai-assistant.hook';
import { useAssistantSessionState, useSharedAssistantSession, type AssistantSession } from '@/contexts/assistant-session-context';
import { useAssistantAccess } from '@/hooks/use-assistant-access.hook';
import { useKnowledgeLibrary } from '@/hooks/use-knowledge.hook';
import { cn } from '@/lib/utils';
import { useAiApi } from '@/api/ai.api';
import type { KnowledgeLibrary } from '../utils/library';
import { checksToMake } from './draft-notes';
import { DraftMessage, StaffNotes } from './draft-reply';
import { MarkdownView } from './markdown-view';
import { AskInputs, STAFF_NOTES_LABEL } from './ask-inputs';
import { submissionFor } from './ask-submission';

interface ModeInfo {
    label: string;
    icon: LucideIcon;
    /** What this mode is for, shown on its start-screen button. */
    blurb: string;
    placeholder: string;
    /** A pasted customer message is several lines, so Enter must add a line there and a shortcut sends. */
    isDraft: boolean;
    pendingText: string;
}

export const MODES: Record<AiMode, ModeInfo> = {
    procedures: {
        label: 'Procedures',
        icon: BookOpen,
        blurb: 'Ask how the desk does something, or what a price is right now.',
        placeholder: 'Ask a question…',
        isDraft: false,
        pendingText: 'Looking through the procedures…',
    },
    email: {
        label: 'Email',
        icon: Mail,
        blurb: 'Paste a customer’s email and get a reply drafted, with live prices if they ask.',
        placeholder: 'Paste the customer’s email here…',
        isDraft: true,
        pendingText: 'Drafting a reply…',
    },
    whatsapp: {
        label: 'WhatsApp',
        icon: MessageCircle,
        blurb: 'Paste a customer’s WhatsApp message and get a short reply drafted.',
        placeholder: 'Paste the customer’s WhatsApp message here…',
        isDraft: true,
        pendingText: 'Drafting a reply…',
    },
};

export const MODE_ORDER: AiMode[] = ['procedures', 'email', 'whatsapp'];

const STATUS_LABEL: Record<AiAnswerStatus, { label: string; icon: typeof BadgeCheck; className: string }> = {
    answered: { label: 'Answered from the SOPs', icon: BadgeCheck, className: '' },
    refused: { label: 'Not covered by approved SOPs', icon: CircleHelp, className: 'text-muted-foreground' },
    uncited: {
        label: 'No valid citation - check before using',
        icon: TriangleAlert,
        className: 'border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-400',
    },
};

/**
 * The assistant, in a side panel (docs/AI-AGENT-PLAN.md). Three things staff
 * can ask of it: how the desk works (Procedures), or to draft a reply to a
 * customer's pasted Email or WhatsApp message. Prices it quotes are live and
 * match the product table. Who sees it and which modes they get follow
 * useAssistantAccess(), the same rule the API enforces (decision D-24).
 */
/**
 * Where the header button shows its word. Beside the icon on a wide screen (wider still with the shared tools, v12);
 * a phone's header has no room for that, so there it goes underneath. In between, the word would cut the page title off.
 */
const TOGGLE_ON_PHONE = 'phone:h-auto phone:min-h-[44px] phone:w-auto phone:min-w-[44px] phone:flex-col phone:gap-0 phone:px-0 phone:text-[9px] phone:leading-tight';
const TOGGLE_WIDE = preview.v12
    ? { button: 'min-[1440px]:w-auto min-[1440px]:gap-1.5 min-[1440px]:px-2.5', word: 'hidden phone:inline min-[1440px]:inline' }
    : { button: 'xl:w-auto xl:gap-1.5 xl:px-2.5', word: 'hidden phone:inline xl:inline' };

/** The header button: opens and closes the assistant panel. */
export function AssistantToggle() {
    const { open, toggle } = useAssistantDock();
    const { ask } = useAssistantAccess();
    if (!ask) return null;
    return (
        <Button
            variant={open ? 'default' : 'outline'}
            size={features.redesign ? 'icon' : 'sm'}
            aria-pressed={open}
            className={cn(TOGGLE_ON_PHONE, TOGGLE_WIDE.button)}
            title="Ask the assistant (preview)"
            aria-label="Ask the assistant (preview)"
            onClick={toggle}
        >
            <Sparkles aria-hidden /> <span className={TOGGLE_WIDE.word}>Assistant</span>
        </Button>
    );
}

/**
 * The assistant, docked beside the page. On the dashboard it takes the Pricing
 * Tools panel's slot (and width), so the table stays usable beside it; elsewhere
 * it simply pushes the page. It stays mounted while closed, so a conversation
 * survives closing and reopening the panel. Behind `preview.v12` the layout
 * hosts it on every page and the conversation is shared between them.
 */
export function AssistantDock() {
    const { ask, modes } = useAssistantAccess();
    if (!ask) return null;
    return preview.v12 ? <SharedDockPanel modes={modes} /> : <OwnDockPanel modes={modes} />;
}

function OwnDockPanel({ modes }: { modes: AiMode[] }) {
    const { open } = useAssistantDock();
    return <AssistantDockPanel modes={modes} session={useAssistantSessionState(open)} />;
}

function SharedDockPanel({ modes }: { modes: AiMode[] }) {
    return <AssistantDockPanel modes={modes} session={useSharedAssistantSession()} />;
}

function AssistantDockPanel({ modes, session }: { modes: AiMode[]; session: AssistantSession }) {
    const { open, close, context, clearContext } = useAssistantDock();
    const { library } = useKnowledgeLibrary();
    const { assistant, mode, setMode, draft, setDraft, notes, setNotes } = session;
    const endRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        document.addEventListener('dock-sheet-dismiss', close);
        return () => document.removeEventListener('dock-sheet-dismiss', close);
    }, [close]);
    const inputRef = useRef<HTMLTextAreaElement>(null);

    // Keep the newest answer in view. A shared conversation is already there when a page mounts a closed panel, which
    // must not scroll the page to it; opening the panel then does.
    const hidden = preview.v12 && !open;
    useEffect(() => {
        if (!hidden) endRef.current?.scrollIntoView({ block: 'end' });
    }, [assistant.exchanges, assistant.pending, hidden]);

    // Opened from a procedure: the question is about the procedures, so skip the picker.
    useEffect(() => {
        if (context && open) setMode((current) => current ?? 'procedures');
    }, [context, open, setMode]);

    // Choosing a mode puts the cursor in the box, ready to type or paste. A mode carried over from another page was not
    // just chosen, so it does not take the cursor.
    const focusedMode = useRef(mode);
    useEffect(() => {
        if (mode && mode !== focusedMode.current) inputRef.current?.focus();
        focusedMode.current = mode;
    }, [mode]);

    const info = mode ? MODES[mode] : null;
    const limit = mode ? aiInputLimit(mode) : 0;
    const off = assistant.status && !assistant.status.enabled;
    const canSend = Boolean(mode) && draft.trim().length > 0 && !assistant.pending && !off;

    const submit = async () => {
        if (!mode || !canSend) return;
        const submission = submissionFor({ mode, question: draft, notes, about: context?.title });
        setDraft('');
        if (submission.mode !== 'procedures') setNotes('');
        await assistant.send(submission);
    };

    return (
        <DockedPanel side="right" open={open} width={RIGHT_PANEL_WIDTH} label="Assistant" phoneSheet>
            <>
                <div className="flex items-start justify-between gap-2 border-b p-4">
                    <div className="min-w-0">
                        <div className="flex items-center gap-2 font-semibold">
                            Ask the assistant
                            <Badge variant="outline" className="text-muted-foreground">
                                Preview
                            </Badge>
                        </div>
                        <p className="text-muted-foreground mt-1 text-sm">{info ? info.blurb : 'What do you need help with?'}</p>
                    </div>
                    <Button type="button" variant="ghost" size="icon" className="-mt-1 -mr-2 size-8 shrink-0 cursor-pointer" aria-label="Close the assistant" onClick={close}>
                        <X className="size-4" />
                    </Button>
                </div>

                {mode && (
                    <div role="tablist" aria-label="What to ask" className="flex gap-1 border-b p-2">
                        {MODE_ORDER.filter((id) => modes.includes(id)).map((id) => {
                            const Icon = MODES[id].icon;
                            return (
                                <button
                                    key={id}
                                    type="button"
                                    role="tab"
                                    aria-selected={mode === id}
                                    onClick={() => setMode(id)}
                                    className={cn(
                                        'inline-flex flex-1 items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none',
                                        mode === id ? 'bg-muted text-foreground' : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground',
                                    )}
                                >
                                    <Icon className="size-4" aria-hidden /> {MODES[id].label}
                                </button>
                            );
                        })}
                    </div>
                )}

                {off && (
                    <p role="note" className="m-4 mb-0 rounded-lg border bg-muted/50 px-3 py-2 text-sm">
                        The assistant is switched off. Set <code className="rounded-sm bg-muted px-1">AI_ENABLED=true</code> in <code className="rounded-sm bg-muted px-1">apps/api/.env</code> and
                        restart the API.
                    </p>
                )}
                {assistant.statusError && (
                    <p role="alert" className="m-4 mb-0 rounded-lg border border-destructive/40 px-3 py-2 text-sm text-destructive">
                        Couldn’t reach the assistant. Is the API running?
                    </p>
                )}

                <div className="flex-1 space-y-5 overflow-y-auto p-4">
                    {context && (
                        <p className="flex w-fit max-w-full items-center gap-1 rounded-full border border-dashed py-0.5 pr-1 pl-2.5 text-xs text-muted-foreground">
                            <span className="min-w-0 truncate">Asking about: {context.title}</span>
                            <button
                                type="button"
                                onClick={clearContext}
                                aria-label="Stop asking about this procedure"
                                className="flex size-6 shrink-0 items-center justify-center rounded-full hover:bg-muted focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
                            >
                                <X className="size-3" aria-hidden />
                            </button>
                        </p>
                    )}
                    {mode === null && assistant.exchanges.length === 0 ? (
                        <ul className="flex flex-col gap-3">
                            {MODE_ORDER.filter((id) => modes.includes(id)).map((id) => {
                                const { label, icon: Icon, blurb } = MODES[id];
                                return (
                                    <li key={id}>
                                        <button
                                            type="button"
                                            onClick={() => setMode(id)}
                                            disabled={Boolean(off)}
                                            className="flex w-full items-start gap-3 rounded-lg border px-4 py-3 text-left transition-colors hover:bg-muted focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none disabled:opacity-50"
                                        >
                                            <Icon className="mt-0.5 size-5 shrink-0 text-primary-text" aria-hidden />
                                            <span>
                                                <span className="block text-sm font-medium">{label}</span>
                                                <span className="block text-sm text-muted-foreground">{blurb}</span>
                                            </span>
                                        </button>
                                    </li>
                                );
                            })}
                        </ul>
                    ) : (
                        assistant.exchanges.map((exchange) => (
                            <ExchangeView key={exchange.id} exchange={exchange} library={library} onNavigate={() => undefined} />
                        ))
                    )}
                    {mode && assistant.exchanges.length === 0 && (
                        <p className="text-sm text-muted-foreground">
                            {info?.isDraft ? 'Paste the message below, then send. The reply comes with notes for you, and live prices when the customer asks.' : 'Type your question below.'}
                        </p>
                    )}
                    {assistant.pending && info && (
                        <p className="flex items-center gap-2 text-sm text-muted-foreground" role="status">
                            <Loader2 className="size-4 animate-spin" aria-hidden /> {info.pendingText}
                        </p>
                    )}
                    <div ref={endRef} />
                </div>

                {mode && info && (
                    <form
                        className="border-t p-3"
                        onSubmit={(event) => {
                            event.preventDefault();
                            void submit();
                        }}
                    >
                        <div className="flex items-end gap-2">
                            <AskInputs
                                mode={mode}
                                question={draft}
                                notes={notes}
                                onQuestion={setDraft}
                                onNotes={setNotes}
                                onSubmit={() => void submit()}
                                placeholder={info.placeholder}
                                variant="dock"
                                inputRef={inputRef}
                            />
                            <Button type="submit" size="icon" disabled={!canSend} title={info.isDraft ? 'Draft a reply (Ctrl+Enter)' : 'Send (Enter)'} aria-label="Send">
                                <ArrowUp aria-hidden />
                            </Button>
                        </div>
                        <div className="mt-2 flex items-center justify-between text-xs text-muted-foreground">
                            <span>{info.isDraft ? 'Ctrl+Enter to send. Don’t paste ID or account numbers.' : 'Don’t paste customer ID or account numbers.'}</span>
                            <span className="flex items-center gap-3">
                                <span className="tabular-nums">
                                    {draft.length}/{limit}
                                </span>
                                {assistant.exchanges.length > 0 && (
                                    <button
                                        type="button"
                                        onClick={assistant.clear}
                                        className="inline-flex items-center gap-1 hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
                                    >
                                        <Trash2 className="size-3.5" aria-hidden /> Clear
                                    </button>
                                )}
                            </span>
                        </div>
                    </form>
                )}
            </>
        </DockedPanel>
    );
}

export function ExchangeView({ exchange, library, onNavigate }: { exchange: Exchange; library: KnowledgeLibrary; onNavigate: () => void }) {
    const { response, error, mode } = exchange;
    const info = MODES[mode];
    const sources =
        response && response.citations.length > 0
            ? {
                  count: response.citations.length,
                  needsCheck: response.citations.some((citation) => isUnconfirmed(citation, library)),
                  list: <Citations citations={response.citations} onNavigate={onNavigate} library={library} />,
              }
            : null;

    return (
        <div className="space-y-2">
            <div className="rounded-lg bg-muted px-3 py-2 text-sm">
                {info.isDraft && <p className="mb-1 text-xs font-medium text-muted-foreground">{info.label} from the customer</p>}
                <p className={cn('whitespace-pre-wrap', info.isDraft && 'line-clamp-4')}>{exchange.question}</p>
                {exchange.staffNotes && (
                    <div className="mt-2 border-t border-dashed pt-2">
                        <p className="mb-1 text-xs font-medium text-muted-foreground">{STAFF_NOTES_LABEL}</p>
                        <p className="line-clamp-3 whitespace-pre-wrap">{exchange.staffNotes}</p>
                    </div>
                )}
            </div>

            {error && (
                <p role="alert" className="flex gap-2 rounded-lg border border-destructive/40 px-3 py-2 text-sm text-destructive">
                    <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
                    {error}
                </p>
            )}

            {response && (
                <div className="space-y-2.5 rounded-lg border p-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                        <StatusBadge status={response.status} isDraft={info.isDraft} />
                        {response.toolsUsed.length > 0 && (
                            <Badge variant="outline" className="text-muted-foreground">
                                <Coins aria-hidden /> Live prices
                            </Badge>
                        )}
                    </div>
                    <AiGeneratedLabel />

                    {info.isDraft ? (
                        <>
                            {response.status === 'answered' ? (
                                <DraftMessage message={response.answer} label={info.label} channel={exchange.mode === 'email' ? 'email' : 'whatsapp'} checks={checksToMake(response, sources?.needsCheck ?? false)} />
                            ) : (
                                <MarkdownView markdown={response.answer} fromSlug="" library={library} className="text-sm [&_li]:text-sm [&_p]:text-sm" />
                            )}
                            <StaffNotes response={response} sources={sources} library={library} />
                        </>
                    ) : (
                        <>
                            <MarkdownView markdown={response.answer} fromSlug="" library={library} className="text-sm [&_li]:text-sm [&_p]:text-sm" />
                            {response.spotNote && <SpotNote note={response.spotNote} />}
                            {response.warnings.length > 0 && <Warnings warnings={response.warnings} />}
                            {sources?.list}
                        </>
                    )}
                    {features.redesign && response.questionId !== null && <Feedback questionId={response.questionId} />}
                </div>
            )}
        </div>
    );
}

/** Shown on every answer and draft: the assistant can be wrong, so staff check it before they rely on or send it. */
export function AiGeneratedLabel() {
    return <p className="text-xs text-muted-foreground">AI-generated - check before use</p>;
}

/** Was this answer helpful? One rating per answer, changeable; feeds the Chatbot tab in Analytics. */
function Feedback({ questionId }: { questionId: number }) {
    const ai = useAiApi();
    const [rated, setRated] = useState<boolean | null>(null);
    const [failed, setFailed] = useState(false);
    const rate = async (helpful: boolean) => {
        setFailed(false);
        try {
            await ai.rate(questionId, helpful);
            setRated(helpful);
        } catch {
            setFailed(true);
        }
    };
    return (
        <div className="flex items-center gap-1 border-t pt-2 text-xs text-muted-foreground">
            <span className="mr-1">{rated === null ? 'Was this helpful?' : 'Thanks for the feedback.'}</span>
            <Button type="button" variant="ghost" size="icon" className="size-7" aria-label="Helpful" aria-pressed={rated === true} onClick={() => void rate(true)}>
                <ThumbsUp className={cn(rated === true && 'fill-current')} aria-hidden />
            </Button>
            <Button type="button" variant="ghost" size="icon" className="size-7" aria-label="Not helpful" aria-pressed={rated === false} onClick={() => void rate(false)}>
                <ThumbsDown className={cn(rated === false && 'fill-current')} aria-hidden />
            </Button>
            {failed && <span role="alert" className="text-destructive">Couldn&apos;t save that. Try again.</span>}
        </div>
    );
}

/** Staff-only: which spot the prices came from. Not part of the reply, so it is never copied with it. */
function SpotNote({ note }: { note: NonNullable<AskResponse['spotNote']> }) {
    const healthy = note.tone === 'healthy';
    return (
        <p
            className={
                healthy
                    ? 'text-muted-foreground flex gap-2 rounded-md border px-3 py-2 text-sm'
                    : 'flex gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm text-amber-900 dark:text-amber-300'
            }
        >
            {healthy ? <CircleCheck className="mt-0.5 size-4 shrink-0" aria-hidden /> : <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />}
            {note.message}
        </p>
    );
}

function Warnings({ warnings }: { warnings: string[] }) {
    return (
        <ul className="space-y-1 rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm text-amber-900 dark:text-amber-300">
            {warnings.map((warning) => (
                <li key={warning} className="flex gap-2">
                    <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
                    {warning}
                </li>
            ))}
        </ul>
    );
}

function StatusBadge({ status, isDraft }: { status: AiAnswerStatus; isDraft: boolean }) {
    const base = STATUS_LABEL[status];
    // A draft is not "answered from the SOPs"; it is a reply to check and send.
    const label = isDraft ? (status === 'refused' ? 'Couldn’t draft a reply' : 'Draft ready - check before sending') : base.label;
    const Icon = base.icon;
    return (
        <Badge variant="outline" className={cn(base.className)}>
            <Icon aria-hidden /> {label}
        </Badge>
    );
}

/** The answer leaned on a section that still has a fact to confirm. */
function isUnconfirmed(citation: AiCitation, library: KnowledgeLibrary): boolean {
    if (!citation.anchor) return false;
    return Boolean(library.bySlug.get(citation.slug)?.sections.find((section) => section.anchor === citation.anchor)?.hasTodo);
}

/**
 * Each citation opens the article at that section, with the gold "You're here" frame.
 * A section that still has a fact to confirm is marked amber: the answer leaned on something nobody has signed off.
 */
function Citations({ citations, onNavigate, library }: { citations: AiCitation[]; onNavigate: () => void; library: KnowledgeLibrary }) {
    return (
        <ul className="flex flex-wrap gap-1.5" aria-label="Sections used">
            {citations.map((citation) => {
                const unconfirmed = isUnconfirmed(citation, library);
                return (
                    <li key={`${citation.slug}#${citation.anchor ?? ''}`}>
                        <Link
                            to={kbArticlePath(citation.slug, citation.anchor)}
                            onClick={onNavigate}
                            className={cn(
                                'inline-flex min-h-8 items-center gap-1 rounded-md border px-2 py-1 text-xs transition-colors hover:bg-muted focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none',
                                unconfirmed ? 'border-amber-500/40 bg-amber-500/10 text-amber-900 dark:text-amber-300' : 'text-primary-text',
                            )}
                        >
                            {unconfirmed && <TriangleAlert className="size-3 shrink-0" aria-hidden />}
                            <span className="min-w-0">
                                {unconfirmed && <span className="font-semibold">Not confirmed yet · </span>}
                                {citation.title}
                                {citation.heading && <span className="text-muted-foreground"> › {citation.heading}</span>}
                            </span>
                        </Link>
                    </li>
                );
            })}
        </ul>
    );
}
