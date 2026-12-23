import type {
    MatchCatalogue,
    NotebookNote,
    NotebookNoteCreate,
    NotebookNoteUpdate,
    NotebookQuote,
} from "@goldilocks/shared-types"
import { createAutosave, type SaveState } from "./autosave"
import { noteBody, type NoteDraft } from "./note-body"
import { pickStatus, readNote } from "./note-model"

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
    /** "Today" and "tomorrow" in the text count from here: when the note was first typed, then the server's createdAt. */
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
    /** Sends what is waiting and answers the note's id; null when it could not be saved. */
    save: () => Promise<number | null>
    /** A quote the server just saved or marked as sent. */
    quoteSaved: (quote: NotebookQuote) => void
    remove: () => Promise<void>
    /** Saves what is on screen, then lets `give` move the note away; nothing is written to it afterwards. */
    handOver: (give: (noteId: number) => Promise<unknown>) => Promise<void>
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

/** `newer` wins for a quote in both; newest version first. */
const mergeQuotes = (newer: readonly NotebookQuote[], older: readonly NotebookQuote[]): NotebookQuote[] =>
    [...newer, ...older.filter((o) => !newer.some((n) => n.id === o.id))].sort((a, b) => b.version - a.version)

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
            // What a reopened note counts from, so its dates do not shift.
            writtenAt: new Date(result.createdAt),
            // A quote saved while this request was on its way is not in its answer.
            saved: { ...result, quotes: mergeQuotes(result.quotes, state.saved?.quotes ?? []) },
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

    const change: NoteSession["change"] = (next) => {
        const draft = { ...state.draft, ...next(state.draft) }
        // A blank note can sit open for days: it is written when the first text goes in, not when it was opened.
        const firstTyped = state.id === null && !state.draft.text.trim() && !!draft.text.trim()
        set({ draft, ...(firstTyped ? { writtenAt: new Date() } : {}) })
        autosave.touch()
    }

    const save = async () => {
        autosave.flush()
        await inFlight
        // Typed again while that was on its way: once more.
        if (autosave.pending()) {
            autosave.flush()
            await inFlight
        }
        return state.saveState === "failed" ? null : state.id
    }

    return {
        getState: () => state,
        subscribe: (listener) => {
            listeners.add(listener)
            return () => void listeners.delete(listener)
        },
        change,
        save,
        handOver: async (give) => {
            const id = await save()
            if (id === null) throw new Error("The note is not saved yet.")
            autosave.stop()
            await inFlight
            try {
                await give(id)
            } catch (error) {
                autosave.resume()
                throw error
            }
            onSaved()
        },
        quoteSaved: (quote) => {
            const { saved, draft } = state
            if (!saved) return
            set({ saved: { ...saved, quotes: mergeQuotes([quote], saved.quotes) } })
            // The server moves a quote that goes out to "sent"; the next save must not move it back.
            const type = saved.type
            const open = draft.status === null || draft.status === "missing" || draft.status === "ready"
            if (quote.sentAt && (type === "quote" || type === "buyback") && open) {
                change((d) => pickStatus(d.corrections, type, "sent"))
            }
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
