import * as React from "react"
import { NOTEBOOK_TEXT_MAX, type MatchCatalogue, type NotebookContact, type Product } from "@goldilocks/shared-types"
import { Button } from "@/components/ui/button"
import { StatusDot } from "@/components/status-dot"
import { cn } from "@/lib/utils"
import { HandOver } from "./links-section"
import { NoteCard } from "./note-card"
import { readNote } from "./note-model"
import type { NoteSession } from "./note-session"

const SAVE_LABELS = { saved: "Saved", saving: "Saving…", failed: "Not saved. Trying again." }

export function WriteView({
    session,
    products,
    catalogue,
    onDelete,
    onHandOver,
    onShowContact,
    narrow = false,
}: {
    session: NoteSession
    products: readonly Product[]
    catalogue: MatchCatalogue
    onDelete: (session: NoteSession) => Promise<void>
    onShowContact: (contact: NotebookContact) => void
    onHandOver: (session: NoteSession, toUserId: string) => Promise<void>
    /** In a column too thin for the text and the card side by side (`preview.v13`). */
    narrow?: boolean
}) {
    const state = React.useSyncExternalStore(session.subscribe, session.getState)
    const parsed = React.useMemo(
        () => readNote(state.draft.text, state.draft.corrections, catalogue, state.writtenAt),
        [state.draft.text, state.draft.corrections, catalogue, state.writtenAt],
    )
    // A note that comes back on screen is typed on at its end, not before its first word.
    const caretToEnd = React.useCallback((box: HTMLTextAreaElement | null) => box?.setSelectionRange(box.value.length, box.value.length), [])
    const [asking, setAsking] = React.useState<"delete" | "failed" | "hand-over" | null>(null)
    const empty = state.id === null && !state.draft.text

    return (
        <div className={cn("flex min-h-0 flex-1 flex-col overflow-y-auto", !narrow && "md:flex-row md:overflow-hidden")}>
            <div className={cn("flex min-h-64 flex-col gap-2 p-4", !narrow && "md:min-h-0 md:flex-1", narrow && "shrink-0")}>
                <textarea
                    ref={caretToEnd}
                    autoFocus
                    aria-label="Note"
                    className="border-input bg-background focus-visible:ring-ring min-h-0 flex-1 resize-none rounded-md border p-3 text-base leading-7 outline-none focus-visible:ring-2"
                    placeholder={"quote\nName\nPhone\n3x 1oz bar 3.5\nring back at 3"}
                    maxLength={NOTEBOOK_TEXT_MAX}
                    value={state.draft.text}
                    onChange={(e) => {
                        const text = e.target.value
                        session.change(() => ({ text }))
                    }}
                />
                <div className="flex min-h-8 flex-wrap items-center gap-2 text-xs">
                    <span role="status" className="text-muted-foreground flex flex-1 items-center gap-1.5">
                        {!empty && (
                            <>
                                <StatusDot tone={state.saveState === "failed" ? "bad" : state.saveState === "saved" ? "ok" : "muted"} />
                                {SAVE_LABELS[state.saveState]}
                            </>
                        )}
                    </span>
                    {asking === "hand-over" ? (
                        <HandOver onHandOver={(to) => onHandOver(session, to)} onClose={() => setAsking(null)} />
                    ) : asking === "delete" || asking === "failed" ? (
                        <>
                            <span>{asking === "failed" ? "Could not delete. Try again?" : "Delete this note?"}</span>
                            <Button
                                size="sm"
                                variant="destructive"
                                onClick={() => onDelete(session).then(() => setAsking(null), () => setAsking("failed"))}
                            >
                                Delete
                            </Button>
                            <Button size="sm" variant="ghost" onClick={() => setAsking(null)}>
                                Keep
                            </Button>
                        </>
                    ) : (
                        !empty && (
                            <>
                                <Button size="sm" variant="ghost" onClick={() => setAsking("hand-over")}>
                                    Hand to a colleague
                                </Button>
                                <Button size="sm" variant="ghost" onClick={() => setAsking("delete")}>
                                    Delete note
                                </Button>
                            </>
                        )
                    )}
                </div>
            </div>
            <div className={cn("border-border border-t p-4", !narrow && "md:w-[clamp(300px,45%,420px)] md:shrink-0 md:overflow-y-auto md:border-t-0 md:border-l")}>
                <NoteCard
                    session={session}
                    state={state}
                    parsed={parsed}
                    products={products}
                    onShowContact={onShowContact}
                    catalogue={catalogue}
                />
            </div>
        </div>
    )
}
