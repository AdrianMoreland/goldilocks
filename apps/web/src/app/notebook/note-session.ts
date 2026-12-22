import type {
    MatchCatalogue,
    NotebookNote,
    NotebookNoteCreate,
    NotebookNoteUpdate,
} from "@goldilocks/shared-types"
import { createAutosave, type SaveState } from "./autosave"
import { noteBody, type NoteDraft } from "./note-body"
import { readNote } from "./note-model"

/**
 * One open note: what is on screen plus its autosave. It lives outside the views, so switching note or view never
 * drops a change that has not reached the server. Held in memory only.
 */

export interface NoteSessionApi {
    create: (body: NotebookNoteCreate) => Promise<NotebookNote>
    update: (id: number, body: NotebookNoteUpdate) => Promise<NotebookNote>
    remove: (id: number) => Promise<unknown>
}

export interface NoteSessionState {
    /** Stable for the life of the session, also before the note has an id. */
    key: string
    id: number | null
    draft: NoteDraft
    /** "Today" and "tomorrow" in the text count from here. */
    writtenAt: Date
    saveState: SaveState
    /** The last answer of the server: the linked customer and the saved quotes. */
    saved: NotebookNote | null
}

export interface NoteSession {
    getState: () => NoteSessionState
    subscribe: (listener: () => void) => () => void
    change: (change: (draft: NoteDraft) => Partial<NoteDraft>) => void
    flush: () => void
    pending: () => boolean
    remove: () => Promise<void>
}

export interface NoteSessionOptions {
    api: NoteSessionApi
    /** Read at each save, so a catalogue that arrives late is used. */
    catalogue: () => MatchCatalogue
    /** Called after anything was written or deleted on the server. */
    onSaved: () => void
    note?: NotebookNote
}

const draftOf = (note?: NotebookNote): NoteDraft => ({
    text: note?.text ?? "",
    corrections: note?.corrections ?? {},
    ticks: {},
    status: note?.status ?? null,
    tasks: note?.tasks ?? [],
})

let sessions = 0

export function createNoteSession({ api, catalogue, onSaved, note }: NoteSessionOptions): NoteSession {
    let state: NoteSessionState = {
        key: note ? `note-${note.id}` : `new-${++sessions}`,
        id: note?.id ?? null,
        draft: draftOf(note),
        writtenAt: note ? new Date(note.createdAt) : new Date(),
        saveState: "saved",
        saved: note ?? null,
    }
    const listeners = new Set<() => void>()
    const set = (next: Partial<NoteSessionState>) => {
        state = { ...state, ...next }
        listeners.forEach((listener) => listener())
    }
    let inFlight: Promise<unknown> = Promise.resolve()

    async function send() {
        const sent = state.draft
        // Nothing typed on a note the server has never seen: no empty notes.
        if (state.id === null && !sent.text.trim() && Object.keys(sent.corrections).length === 0) return
        const parsed = readNote(sent.text, sent.corrections, catalogue(), state.writtenAt)
        const body = noteBody(sent, parsed, state.saved?.customer?.id)
        const result = await (state.id === null ? api.create(body) : api.update(state.id, body))
        const now = state.draft
        set({
            id: result.id,
            saved: result,
            draft: {
                ...now,
                tasks: result.tasks,
                status: now.status === sent.status ? result.status : now.status,
                // Ticks and picks are said once; what was changed again while saving is kept for the next save.
                ticks: Object.fromEntries(Object.entries(now.ticks).filter(([key, done]) => sent.ticks[key] !== done)),
                contactId: now.contactId === sent.contactId ? undefined : now.contactId,
                customerId: now.customerId === sent.customerId ? undefined : now.customerId,
            },
        })
        onSaved()
    }

    const autosave = createAutosave(
        () => {
            const run = send()
            inFlight = run.catch(() => {})
            return run
        },
        (saveState) => set({ saveState }),
    )

    return {
        getState: () => state,
        subscribe: (listener) => {
            listeners.add(listener)
            return () => void listeners.delete(listener)
        },
        change: (change) => {
            set({ draft: { ...state.draft, ...change(state.draft) } })
            autosave.touch()
        },
        flush: autosave.flush,
        pending: autosave.pending,
        remove: async () => {
            autosave.stop()
            await inFlight
            try {
                if (state.id !== null) await api.remove(state.id)
            } catch (error) {
                // Not found: it is already gone, for instance when the answer to an earlier delete was lost.
                if ((error as { status?: number }).status !== 404) {
                    autosave.resume()
                    throw error
                }
            }
            onSaved()
        },
    }
}
