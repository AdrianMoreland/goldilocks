import * as React from "react"
import { useQueryClient } from "@tanstack/react-query"
import type { MatchCatalogue, NotebookNote, Product } from "@goldilocks/shared-types"
import { useNotebookApi } from "@/api/notebook.api"
import { useMarketData } from "@/hooks/use-market-data.hook"
import { queryKeys } from "@/lib/query-keys"
import { catalogueFrom } from "./note-model"
import { createNoteSession, type NoteSession } from "./note-session"

/** The open notes. The window keeps its own; the panel beside a page passes one that outlives the page. */
export interface HeldNotes {
    sessions: NoteSession[]
    current: NoteSession | null
    /** Sessions outlive renders and views; they read the latest api and catalogue through this. */
    latest: { current: { api: ReturnType<typeof useNotebookApi>; catalogue: MatchCatalogue } | null }
}

/** The held notes are a plain object that lives outside React, changed in place. */
const keep = (held: HeldNotes, values: Partial<HeldNotes>) => void Object.assign(held, values)

/** The open notes and the product list the text is read against. */
export function useNotebook(kept?: HeldNotes) {
    const api = useNotebookApi()
    const queryClient = useQueryClient()
    // Not everyone with the notebook may see prices: the window says so instead of a toast.
    const { products: market, error: marketError } = useMarketData({ quiet: true, silentErrors: true })
    const products: readonly Product[] = React.useMemo(() => market ?? [], [market])
    const catalogue = React.useMemo(() => catalogueFrom(products), [products])

    const [held] = React.useState<HeldNotes>(() => kept ?? { sessions: [], current: null, latest: { current: null } })
    React.useLayoutEffect(() => {
        Object.assign(held.latest, { current: { api, catalogue } })
    })

    const open = React.useCallback(
        (note?: NotebookNote) => {
            const already = note && held.sessions.find((s) => s.getState().id === note.id)
            if (already) return already
            const session = createNoteSession({
                note,
                api: {
                    create: (body) => held.latest.current!.api.create(body),
                    update: (id, body) => held.latest.current!.api.update(id, body),
                    remove: (id) => held.latest.current!.api.remove(id),
                },
                catalogue: () => held.latest.current!.catalogue,
                onSaved: () => void queryClient.invalidateQueries({ queryKey: queryKeys.notebook.all }),
            })
            held.sessions.push(session)
            return session
        },
        [held, queryClient],
    )

    const [current, setCurrent] = React.useState<NoteSession>(() => {
        // Before the first effect, and the session made below may read it.
        if (!held.latest.current) Object.assign(held.latest, { current: { api, catalogue } })
        return held.current ?? open()
    })
    React.useEffect(() => {
        keep(held, { current })
    }, [held, current])

    const show = React.useCallback((session: NoteSession) => {
        held.sessions.forEach((s) => s.flush())
        setCurrent(session)
    }, [held])

    const newNote = React.useCallback(() => {
        // An untouched note is reused rather than piling up blank ones.
        const { id, draft } = current.getState()
        if (id === null && !draft.text && Object.keys(draft.corrections).length === 0) return current
        const session = open()
        show(session)
        return session
    }, [current, open, show])

    const openNote = React.useCallback(
        async (id: number) => {
            const already = held.sessions.find((s) => s.getState().id === id)
            show(already ?? open(await held.latest.current!.api.get(id)))
        },
        [held, open, show],
    )

    const deleteNote = React.useCallback(
        async (session: NoteSession) => {
            await session.remove()
            keep(held, { sessions: held.sessions.filter((s) => s !== session) })
            setCurrent(open())
        },
        [held, open],
    )

    const handOver = React.useCallback(
        async (session: NoteSession, toUserId: string) => {
            await session.handOver((id) => held.latest.current!.api.handOver(id, toUserId))
            keep(held, { sessions: held.sessions.filter((s) => s !== session) })
            setCurrent(open())
        },
        [held, open],
    )

    const sessionFor = React.useCallback((id: number) => held.sessions.find((s) => s.getState().id === id), [held])

    React.useEffect(() => {
        const warn = (event: BeforeUnloadEvent) => {
            if (!held.sessions.some((s) => s.pending())) return
            held.sessions.forEach((s) => s.flush())
            event.preventDefault()
        }
        const retry = () => held.sessions.forEach((s) => s.flush())
        window.addEventListener("beforeunload", warn)
        window.addEventListener("online", retry)
        return () => {
            window.removeEventListener("beforeunload", warn)
            window.removeEventListener("online", retry)
        }
    }, [held])

    const pricesUnavailable = !!marketError && products.length === 0

    return { current, newNote, openNote, deleteNote, handOver, sessionFor, products, catalogue, pricesUnavailable }
}
