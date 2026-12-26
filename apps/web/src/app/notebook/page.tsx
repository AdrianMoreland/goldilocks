import * as React from "react"
import { createPortal } from "react-dom"
import { PictureInPicture2, Plus } from "lucide-react"
import { Button } from "@/components/ui/button"
import { preview } from "@/config/features"
import { onNoteAsked } from "@/lib/notebook-note"
import { announceNotebookWindow } from "@/lib/notebook-presence"
import { useKeepOnTop } from "./keep-on-top"
import { NotebookNotices, NotebookViewTabs, NotebookViews, useNotebookScreen } from "./screen"

const VIEWS = [
    { id: "write", label: "Write" },
    { id: "today", label: "Today" },
    { id: "all", label: "All notes" },
] as const

/** The Notebook window: no app menu, only the notebook. */
export default function NotebookPage() {
    const screen = useNotebookScreen()
    const { view, setView, openNote } = screen
    const keepOnTop = useKeepOnTop()

    React.useEffect(() => {
        document.title = "Notebook"
    }, [])

    // Pages beside which the Notebook could open are told this window has it (`preview.v13`).
    React.useEffect(() => (preview.v13 ? announceNotebookWindow() : undefined), [])

    // "Pop out" of the panel names the note that was on screen there; so does a line on Today (`preview.v17`).
    React.useEffect(() => {
        const id = Number(new URLSearchParams(window.location.search).get("note"))
        if ((preview.v13 || preview.v17) && Number.isInteger(id) && id > 0) openNote(id).catch(() => {})
        // Once, for the address the window was opened with.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [])

    // A line on Today (`preview.v17`) asks this window to show its note, without reloading it.
    React.useEffect(
        () =>
            !preview.v17 ? undefined : onNoteAsked((id) => {
                openNote(id)
                    .then(() => setView("write"))
                    .catch(() => {})
            }),
        [openNote, setView],
    )

    const content = (
        <div className="bg-background text-foreground flex h-svh flex-col">
            <header className="border-border flex flex-wrap items-center gap-2 border-b px-4 py-2">
                <h1 className="text-base font-semibold">Notebook</h1>
                <NotebookViewTabs views={VIEWS} view={view} onView={setView} />
                <div className="ml-auto flex items-center gap-2">
                    <Button
                        size="sm"
                        onClick={screen.startNote}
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
            <NotebookNotices screen={screen} />
            <NotebookViews screen={screen} />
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
