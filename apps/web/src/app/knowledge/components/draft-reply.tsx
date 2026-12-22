import { Fragment, useId, useState, type ReactNode } from 'react';
import { BookOpen, Check, ChevronDown, CircleCheck, Copy, StickyNote, TriangleAlert, type LucideIcon } from 'lucide-react';
import type { AskResponse } from '@goldilocks/shared-types';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { copyDraft, type DraftChannel } from '../utils/draft-copy';
import type { KnowledgeLibrary } from '../utils/library';
import { staffPills, type StaffPill } from './draft-notes';
import { MarkdownView } from './markdown-view';

const AMBER = 'border-amber-500/40 bg-amber-500/10 text-amber-900 dark:text-amber-300';
const PILL_ICON: Record<StaffPill['kind'], LucideIcon> = { warning: TriangleAlert, spot: CircleCheck, note: StickyNote };

/** The message to send, alone in its card. Copy writes exactly this text (an email also as HTML, with its prices in a table): nothing for staff is ever inside it. */
export function DraftMessage({ message, label, channel, checks }: { message: string; label: string; channel: DraftChannel; checks: number }) {
    const [copied, setCopied] = useState(false);

    const copy = async () => {
        try {
            await copyDraft(message, channel);
            setCopied(true);
            window.setTimeout(() => setCopied(false), 2000);
        } catch {
            // Clipboard access can be refused (e.g. an insecure origin); the text is still selectable.
        }
    };

    return (
        <section aria-label={`${label} reply to send`} className="bg-background overflow-hidden rounded-lg border shadow-xs">
            <div className="flex items-center justify-between gap-2 border-b py-1.5 pr-1.5 pl-3">
                <p className="min-w-0 text-xs font-medium">{label} reply</p>
                <div className="flex shrink-0 items-center gap-2">
                    {checks > 0 && (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-800 dark:text-amber-300">
                            <TriangleAlert className="size-3.5" aria-hidden /> {checks} to check first
                        </span>
                    )}
                    <Button type="button" size="sm" onClick={() => void copy()}>
                        {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
                        {copied ? 'Copied' : 'Copy'}
                    </Button>
                </div>
            </div>
            <p className="px-3 py-2.5 text-sm leading-relaxed break-words whitespace-pre-wrap">{message}</p>
            <span role="status" className="sr-only">
                {copied ? 'Reply copied to the clipboard' : ''}
            </span>
        </section>
    );
}

interface Sources {
    count: number;
    /** A section used still has a fact nobody has confirmed. */
    needsCheck: boolean;
    list: ReactNode;
}

/**
 * Everything for the staff member, below the message and never part of it: one closed pill per note, and the full
 * text of the open one right under it. One opens at a time, so the notes never grow back into a wall of text.
 */
export function StaffNotes({ response, sources, library }: { response: Pick<AskResponse, 'warnings' | 'spotNote' | 'notes'>; sources: Sources | null; library: KnowledgeLibrary }) {
    const panelId = useId();
    const [open, setOpen] = useState<number | null>(null);
    const pills = staffPills(response);
    if (pills.length === 0 && !sources) return null;

    const sourcesIndex = pills.length;
    const toggle = (index: number) => setOpen((current) => (current === index ? null : index));
    const showSources = open === sourcesIndex;

    return (
        <section aria-label="Notes for you" className="bg-muted/40 space-y-2 rounded-lg border border-dashed p-2.5">
            <p className="text-muted-foreground text-xs">
                <span className="font-medium">Notes for you</span> · not part of the reply
            </p>
            <ul className="flex flex-wrap gap-1.5">
                {pills.map((pill, index) => (
                    <Fragment key={index}>
                        <li className="max-w-full min-w-0">
                            <Pill icon={pill.needsCheck ? TriangleAlert : PILL_ICON[pill.kind]} label={pill.label} needsCheck={pill.needsCheck} open={open === index} panelId={panelId} onClick={() => toggle(index)} />
                        </li>
                        {open === index && (
                            <li id={panelId} className={cn('w-full rounded-md border px-3 py-2 text-sm', pill.needsCheck ? AMBER : 'bg-background')}>
                                {pill.kind === 'note' ? (
                                    <MarkdownView markdown={pill.text} fromSlug="" library={library} className={cn('text-sm break-words [&_li]:text-sm [&_p]:text-sm [&_p]:leading-relaxed', pill.needsCheck && 'text-inherit')} />
                                ) : (
                                    <p className="leading-relaxed break-words">{pill.text}</p>
                                )}
                            </li>
                        )}
                    </Fragment>
                ))}
                {sources && (
                    <>
                        <li className="max-w-full min-w-0">
                            <Pill icon={sources.needsCheck ? TriangleAlert : BookOpen} label={`Sources (${sources.count})`} needsCheck={sources.needsCheck} open={showSources} panelId={panelId} onClick={() => toggle(sourcesIndex)} />
                        </li>
                        {showSources && (
                            <li id={panelId} className="w-full">
                                {sources.list}
                            </li>
                        )}
                    </>
                )}
            </ul>
        </section>
    );
}

function Pill({ icon: Icon, label, needsCheck, open, panelId, onClick }: { icon: LucideIcon; label: string; needsCheck: boolean; open: boolean; panelId: string; onClick: () => void }) {
    return (
        <button
            type="button"
            aria-expanded={open}
            aria-controls={open ? panelId : undefined}
            onClick={onClick}
            className={cn(
                'focus-visible:ring-ring/50 inline-flex min-h-9 max-w-64 min-w-0 cursor-pointer items-center gap-1.5 rounded-full border px-3 text-left text-xs transition-colors focus-visible:ring-[3px] focus-visible:outline-none md:min-h-7 md:px-2.5',
                needsCheck ? cn(AMBER, 'font-medium hover:bg-amber-500/20') : 'bg-background hover:bg-muted',
                open && (needsCheck ? 'border-amber-500 bg-amber-500/20' : 'border-foreground/40 bg-muted'),
            )}
        >
            <Icon className={cn('size-3.5 shrink-0', !needsCheck && 'text-muted-foreground')} aria-hidden />
            {needsCheck && <span className="sr-only">Check before sending: </span>}
            <span className="min-w-0 truncate">{label}</span>
            <ChevronDown className={cn('size-3.5 shrink-0 opacity-60 transition-transform motion-reduce:transition-none', open && 'rotate-180')} aria-hidden />
        </button>
    );
}
