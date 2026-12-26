import * as React from "react"
import { useMyPermissions } from "@/api/permissions.api"
import { DockedPanel, RIGHT_PANEL_WIDTH } from "@/components/docked-panel"
import { useAuth } from "@/contexts/auth-context"
import { useAssistantDock } from "@/contexts/docks-context"
import { useNotebookPlace } from "@/lib/notebook-place"
import { claimNotebookPanel, isNotebookWindowOpen, watchNotebook } from "@/lib/notebook-presence"
import { setNotebookBesideOpener } from "@/lib/open-notebook"
import { notebookPanel } from "@/app/notebook/panel-store"

const NotebookPanel = React.lazy(() => import("@/app/notebook/panel"))

/**
 * Hosts the Notebook beside the page for someone who chose that in Settings (`preview.v13`). While the Notebook window
 * is open, the Notebook button brings the window forward instead.
 */
export function NotebookDock() {
    const { user } = useAuth()
    const { can } = useMyPermissions()
    const [place] = useNotebookPlace()
    const assistant = useAssistantDock()
    const state = React.useSyncExternalStore(notebookPanel.subscribe, notebookPanel.getState)
    const userId = user?.id
    const allowed = !!userId && can("page.notebook")
    const beside = allowed && place === "beside"

    React.useEffect(() => {
        const { userId: owner } = notebookPanel.getState()
        if (userId && owner && owner !== userId) notebookPanel.forget()
    }, [userId])

    // Back to the window in Settings: the panel goes.
    React.useEffect(() => {
        if (userId && place !== "beside") notebookPanel.drop()
    }, [userId, place])

    const closeAssistant = assistant.close
    React.useEffect(() => {
        if (!beside) return
        watchNotebook()
        return setNotebookBesideOpener(() => {
            if (isNotebookWindowOpen()) return false
            notebookPanel.open(userId)
            return true
        })
    }, [beside, userId])

    // The two panels share the right-hand side: the one asked for last has it.
    // Kept after the Notebook has moved elsewhere, for as long as something in it could not be saved.
    const kept = allowed && state.unsaved
    const shown = (beside || kept) && state.open && state.userId === userId
    const asked = React.useRef(state.asked)
    React.useEffect(() => {
        if (asked.current === state.asked) return
        asked.current = state.asked
        claimNotebookPanel()
        closeAssistant()
    }, [state.asked, closeAssistant])
    const hadAssistant = React.useRef(assistant.open)
    React.useEffect(() => {
        if (assistant.open && !hadAssistant.current) notebookPanel.close()
        hadAssistant.current = assistant.open
    }, [assistant.open])

    React.useEffect(() => {
        document.addEventListener("dock-sheet-dismiss", notebookPanel.close)
        return () => document.removeEventListener("dock-sheet-dismiss", notebookPanel.close)
    }, [])

    if (!(beside || state.leaving) || !state.held || state.userId !== userId) return null
    return (
        <DockedPanel side="right" open={shown} width={RIGHT_PANEL_WIDTH} label="Notebook" phoneSheet>
            <React.Suspense fallback={<p className="text-muted-foreground p-4 text-sm">Loading…</p>}>
                <NotebookPanel key={state.key} held={state.held} userId={userId} asked={state.asked} leaving={state.leaving} unsaved={state.unsaved} />
            </React.Suspense>
        </DockedPanel>
    )
}
