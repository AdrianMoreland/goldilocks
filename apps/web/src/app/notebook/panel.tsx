import * as React from "react"
import { ExternalLink, Plus, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { reserveNotebookWindow } from "@/lib/open-notebook"
import { notebookPanel } from "./panel-store"
import { NotebookNotices, NotebookViewTabs, NotebookViews, useNotebookScreen } from "./screen"
import type { HeldNotes } from "./use-notebook"

const VIEWS = [
    { id: "write", label: "Write" },
    { id: "today", label: "Today" },
] as const

/** The Notebook beside a page: Write and Today in one narrow column. */
export default function NotebookPanel({
    held,
    userId,
    asked,
    leaving: handingOver,
    unsaved,
}: {
    held: HeldNotes
    userId: string
    asked: number
    /** The Notebook is moving elsewhere: nothing more is taken in here. */
    leaving: boolean
    unsaved: boolean
}) {
    // A list sent from the Trade tool is shown, also when the panel had been closed.
    const show = React.useCallback(() => notebookPanel.open(userId), [userId])
    const screen = useNotebookScreen(held, show, !handingOver)
    const [popping, setPopping] = React.useState(false)
    const root = React.useRef<HTMLDivElement>(null)

    React.useEffect(() => {
        // After the panel is no longer inert, and after a closing menu or search has put the focus back.
        const timer = setTimeout(() => root.current?.querySelector("textarea")?.focus(), 50)
        return () => clearTimeout(timer)
    }, [asked])

    const popOut = async () => {
        const view = reserveNotebookWindow()
        if (!view) return screen.setNotice("The browser blocked the window. Allow pop-ups for this site and try again.")
        // Nothing can be typed while it is saved, so the window gets all of it.
        setPopping(true)
        const session = screen.current
        const { id, draft } = session.getState()
        const blank = id === null && !draft.text.trim() && Object.keys(draft.corrections).length === 0
        const saved = await Promise.all(held.sessions.map(async (s) => (await s.save()) !== null || !s.pending()))
        const noteId = blank ? null : session.getState().id
        if (saved.includes(false) || (!blank && noteId === null)) {
            view.cancel()
            setPopping(false)
            return screen.setNotice("Not saved yet, so the note stays here. Try again in a moment.")
        }
        view.show(noteId)
        notebookPanel.drop()
    }

    return (
        // On a phone every control is big enough for a thumb.
        <div
            ref={root}
            inert={popping}
            className="flex min-h-0 flex-1 flex-col max-md:[&_button]:min-h-[44px] max-md:[&_button]:min-w-[44px] max-md:[&_input:not([type=checkbox])]:min-h-[44px] max-md:[&_select]:min-h-[44px]"
        >
            <header className="border-border flex flex-wrap items-center gap-2 border-b px-4 py-2">
                <h2 className="text-base font-semibold">Notebook</h2>
                <div className="ml-auto flex items-center gap-1">
                    <Button size="sm" variant="outline" onClick={() => void popOut()}>
                        <ExternalLink className="size-4" />
                        Pop out
                    </Button>
                    <Button size="icon" variant="ghost" className="size-8" aria-label="Close the notebook" onClick={notebookPanel.close}>
                        <X className="size-4" />
                    </Button>
                </div>
                <div className="flex w-full items-center gap-2">
                    <NotebookViewTabs views={VIEWS} view={screen.view} onView={screen.setView} />
                    <Button size="sm" className="ml-auto" onClick={screen.startNote}>
                        <Plus className="size-4" />
                        New note
                    </Button>
                </div>
            </header>
            {unsaved && (
                <p role="alert" className="border-border text-destructive border-b px-4 py-2 text-sm">
                    Not saved yet, so it stays here until it is saved. Do not type in this note anywhere else meanwhile.
                </p>
            )}
            <NotebookNotices screen={screen} />
            <NotebookViews screen={screen} narrow />
        </div>
    )
}
