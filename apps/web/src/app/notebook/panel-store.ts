import { onNotebookTakenOver } from "@/lib/notebook-presence"
import type { HeldNotes } from "./use-notebook"

/**
 * The panel beside the page (`preview.v13`). Every page mounts its own layout, so what is open in it lives here: the
 * same note sessions, with their autosave, follow a person from page to page. Held in memory only.
 */
interface PanelState {
    userId: string | null
    /** Null until the panel is first opened, and again once the Notebook is open somewhere else. */
    held: HeldNotes | null
    /** Changes with `held`, so a new set of notes starts a fresh panel. */
    key: number
    open: boolean
    /** Counts the requests to open it, so each one puts the cursor back in the note. */
    asked: number
    /** The Notebook is moving elsewhere and these notes are being saved first. */
    leaving: boolean
    /** That save failed: the panel stays, with a warning, until it goes through. */
    unsaved: boolean
}

let state: PanelState = { userId: null, held: null, key: 0, open: false, asked: 0, leaving: false, unsaved: false }
const listeners = new Set<() => void>()
const set = (next: Partial<PanelState>) => {
    state = { ...state, ...next }
    listeners.forEach((listener) => listener())
}

const flush = () => state.held?.sessions.forEach((session) => session.flush())
const pending = (held: HeldNotes) => held.sessions.some((session) => session.pending())

/** Forgets `held` once all of it is saved; until then it is kept, and shown as soon as a save has failed. */
function release(held: HeldNotes) {
    const check = () => {
        // Taken back, or someone else signed in: nothing left to do here.
        if (state.held !== held || !state.leaving) return true
        if (!pending(held)) {
            set({ held: null, open: false, leaving: false, unsaved: false })
            return true
        }
        const failed = held.sessions.some((s) => s.pending() && s.getState().saveState === "failed")
        if (failed && !state.unsaved) set({ unsaved: true, open: true })
        return false
    }
    if (check()) return
    const timer = setInterval(() => {
        if (check()) clearInterval(timer)
    }, 500)
}

/** Also on a page without the panel, leaving with something unsaved asks first. */
const warnBeforeLeaving = (event: BeforeUnloadEvent) => {
    if (!state.held || !pending(state.held)) return
    flush()
    event.preventDefault()
}

let watching = false

export const notebookPanel = {
    getState: () => state,
    subscribe: (listener: () => void) => {
        listeners.add(listener)
        return () => void listeners.delete(listener)
    },
    open: (userId: string) => {
        // From the first opening on, on every page: notes held here must go when they are opened somewhere else.
        if (!watching) {
            onNotebookTakenOver(notebookPanel.drop)
            window.addEventListener("beforeunload", warnBeforeLeaving)
        }
        watching = true
        const held = state.userId === userId ? state.held : null
        set({
            userId,
            held: held ?? { sessions: [], current: null, latest: { current: null } },
            key: held ? state.key : state.key + 1,
            open: true,
            asked: state.asked + 1,
            leaving: false,
            unsaved: false,
        })
    },
    close: () => {
        flush()
        set({ open: false })
    },
    /** Saves what is waiting and then forgets the notes, so none is later saved over from an old copy. */
    drop: () => {
        const { held, leaving } = state
        if (!held || leaving) return
        set({ leaving: true })
        flush()
        release(held)
    },
    /** Someone else signed in: nothing of the last person's is shown, or written again. */
    forget: () => {
        const latest = state.held?.latest.current
        if (state.held && latest) {
            const refuse = () => Promise.reject(new Error("Signed out."))
            state.held.latest.current = { ...latest, api: { ...latest.api, create: refuse, update: refuse, remove: refuse } }
        }
        set({ userId: null, held: null, open: false, leaving: false, unsaved: false })
    },
}
