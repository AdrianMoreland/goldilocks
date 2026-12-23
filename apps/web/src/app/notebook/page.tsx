import * as React from "react"
import { createPortal } from "react-dom"
import { PictureInPicture2, Plus } from "lucide-react"
import type { NotebookContact } from "@goldilocks/shared-types"
import { Button } from "@/components/ui/button"
import { onTradeListSent } from "@/lib/notebook-channel"
import { cn } from "@/lib/utils"
import { AllNotesView, NO_FILTERS, type NoteFilters } from "./all-notes-view"
import { appendTradeList } from "./import-list"
import { useKeepOnTop } from "./keep-on-top"
import { TodayView } from "./today-view"
import { useNotebook } from "./use-notebook"
import { WriteView } from "./write-view"

const VIEWS = [
    { id: "write", label: "Write" },
    { id: "today", label: "Today" },
    { id: "all", label: "All notes" },
] as const

/** The Notebook window: no app menu, only the notebook. */
export default function NotebookPage() {
    const { current, newNote, openNote, deleteNote, sessionFor, products, catalogue, pricesUnavailable } = useNotebook()
    const [view, setView] = React.useState<(typeof VIEWS)[number]["id"]>("write")
    const [filters, setFilters] = React.useState<NoteFilters>(NO_FILTERS)
    const keepOnTop = useKeepOnTop()

    React.useEffect(() => {
        document.title = "Notebook"
    }, [])

    // "Send to notebook" in the Trade tool adds to the note on screen.
    React.useEffect(
        () =>
            onTradeListSent((list) => {
                current.change((draft) => appendTradeList(draft, list, catalogue, current.getState().writtenAt))
                setView("write")
            }),
        [current, catalogue],
    )

    const showContact = (contact: NotebookContact) => {
        setFilters({ ...NO_FILTERS, contact })
        setView("all")
    }

    const openInWrite = async (id: number) => {
        await openNote(id)
        setView("write")
    }

    const content = (
        <div className="bg-background text-foreground flex h-svh flex-col">
            <header className="border-border flex flex-wrap items-center gap-2 border-b px-4 py-2">
                <h1 className="text-base font-semibold">Notebook</h1>
                <nav aria-label="Notebook views" className="flex gap-1">
                    {VIEWS.map(({ id, label }) => (
                        <button
                            key={id}
                            type="button"
                            aria-current={view === id ? "page" : undefined}
                            className={cn(
                                "focus-visible:ring-ring h-8 border-b-2 border-transparent px-2 text-sm outline-none focus-visible:ring-2",
                                view === id ? "border-primary font-semibold" : "text-muted-foreground hover:text-foreground",
                            )}
                            onClick={() => setView(id)}
                        >
                            {label}
                        </button>
                    ))}
                </nav>
                <div className="ml-auto flex items-center gap-2">
                    <Button
                        size="sm"
                        onClick={() => {
                            newNote()
                            setView("write")
                        }}
                    >
                        <Plus className="size-4" />
                        New note
                    </Button>
                    {keepOnTop.supported && (
                        <Button
                            size="sm"
                            variant="outline"
                            aria-pressed={!!keepOnTop.floating}
                            onClick={() => (keepOnTop.floating ? keepOnTop.close() : void keepOnTop.open().catch(() => {}))}
                        >
                            <PictureInPicture2 className="size-4" />
                            {keepOnTop.floating ? "Stop floating" : "Keep on top"}
                        </Button>
                    )}
                </div>
            </header>
            {pricesUnavailable && (
                <p role="status" className="border-border text-muted-foreground border-b px-4 py-1 text-xs">
                    Prices and products are unavailable, so products in your notes are not matched.
                </p>
            )}
            {view === "write" ? (
                <WriteView
                    key={current.getState().key}
                    session={current}
                    products={products}
                    catalogue={catalogue}
                    onDelete={deleteNote}
                    onShowContact={showContact}
                />
            ) : view === "today" ? (
                <TodayView catalogue={catalogue} sessionFor={sessionFor} onOpen={openInWrite} />
            ) : (
                <AllNotesView filters={filters} onFilters={setFilters} onOpen={openInWrite} />
            )}
        </div>
    )

    if (!keepOnTop.floating) return content
    return (
        <>
            <div className="bg-background text-foreground flex h-svh flex-col items-center justify-center gap-3 p-4 text-center">
                <p className="text-sm">The notebook is floating on top. Leave this window open.</p>
                <Button variant="outline" size="sm" onClick={keepOnTop.close}>
                    Bring it back
                </Button>
            </div>
            {createPortal(content, keepOnTop.floating.document.body)}
        </>
    )
}
