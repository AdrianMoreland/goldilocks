import * as React from "react"
import type { NotebookContact } from "@goldilocks/shared-types"
import { Button } from "@/components/ui/button"
import { onTradeListSent } from "@/lib/notebook-channel"
import { cn } from "@/lib/utils"
import { AllNotesView, NO_FILTERS, type NoteFilters } from "./all-notes-view"
import { appendTradeList, sideWarning } from "./import-list"
import { readNote } from "./note-model"
import { TodayView } from "./today-view"
import { useClosePaid } from "./use-close-paid"
import { useNotebook, type HeldNotes } from "./use-notebook"
import { WriteView } from "./write-view"

/** What the Notebook window and the panel beside a page have in common: the open note, the view and the messages. */
export function useNotebookScreen(kept?: HeldNotes, onReceived?: () => void, receiving = true) {
    const notebook = useNotebook(kept)
    const { current, newNote, openNote, sessionFor, catalogue } = notebook
    const [view, setView] = React.useState<"write" | "today" | "all">("write")
    const [filters, setFilters] = React.useState<NoteFilters>(NO_FILTERS)
    const [notice, setNotice] = React.useState("")
    useClosePaid(sessionFor, setNotice)
    // About the note on screen, so it goes when another note does.
    const [warning, setWarning] = React.useState("")
    const [warned, setWarned] = React.useState(current)
    if (warned !== current) {
        setWarned(current)
        setWarning("")
    }

    // "Send to notebook" in the Trade tool adds to the note on screen.
    React.useEffect(
        () =>
            !receiving ? undefined : onTradeListSent((list) => {
                const { id, draft, writtenAt } = current.getState()
                const was = id === null && !draft.text ? null : readNote(draft.text, draft.corrections, catalogue, writtenAt).type
                current.change((d) => appendTradeList(d, list, catalogue, current.getState().writtenAt))
                setWarning(sideWarning(was, list.side) ?? "")
                setView("write")
                onReceived?.()
            }),
        [current, catalogue, onReceived, receiving],
    )

    const showContact = (contact: NotebookContact) => {
        setFilters({ ...NO_FILTERS, contact })
        setView("all")
    }

    const openInWrite = async (id: number) => {
        await openNote(id)
        setView("write")
    }

    const startNote = () => {
        newNote()
        setView("write")
    }

    return { ...notebook, view, setView, filters, setFilters, notice, setNotice, warning, setWarning, showContact, openInWrite, startNote }
}

type Screen = ReturnType<typeof useNotebookScreen>

export function NotebookViewTabs({
    views,
    view,
    onView,
}: {
    views: readonly { id: Screen["view"]; label: string }[]
    view: Screen["view"]
    onView: (view: Screen["view"]) => void
}) {
    return (
        <nav aria-label="Notebook views" className="flex gap-1">
            {views.map(({ id, label }) => (
                <button
                    key={id}
                    type="button"
                    aria-current={view === id ? "page" : undefined}
                    className={cn(
                        "focus-visible:ring-ring h-8 border-b-2 border-transparent px-2 text-sm outline-none focus-visible:ring-2",
                        view === id ? "border-primary font-semibold" : "text-muted-foreground hover:text-foreground",
                    )}
                    onClick={() => onView(id)}
                >
                    {label}
                </button>
            ))}
        </nav>
    )
}

export function NotebookNotices({ screen }: { screen: Screen }) {
    return (
        <>
            {screen.pricesUnavailable && (
                <p role="status" className="border-border text-muted-foreground border-b px-4 py-1 text-xs">
                    Prices and products are unavailable, so products in your notes are not matched.
                </p>
            )}
            {[
                { text: screen.warning, dismiss: screen.setWarning },
                { text: screen.notice, dismiss: screen.setNotice },
            ].map(
                ({ text, dismiss }, i) =>
                    text && (
                        <div key={i} role="status" className="border-border flex items-center gap-2 border-b px-4 py-1 text-xs">
                            <span className="flex-1">{text}</span>
                            <Button size="sm" variant="ghost" onClick={() => dismiss("")}>
                                Dismiss
                            </Button>
                        </div>
                    ),
            )}
        </>
    )
}

export function NotebookViews({ screen, narrow }: { screen: Screen; narrow?: boolean }) {
    const { view, current, products, catalogue } = screen
    if (view === "write") {
        return (
            <WriteView
                key={current.getState().key}
                session={current}
                products={products}
                catalogue={catalogue}
                onDelete={screen.deleteNote}
                onHandOver={screen.handOver}
                onShowContact={screen.showContact}
                narrow={narrow}
            />
        )
    }
    if (view === "today") return <TodayView catalogue={catalogue} sessionFor={screen.sessionFor} onOpen={screen.openInWrite} narrow={narrow} />
    return <AllNotesView filters={screen.filters} onFilters={screen.setFilters} onOpen={screen.openInWrite} />
}
