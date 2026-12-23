import * as React from "react"
import { useQueryClient } from "@tanstack/react-query"
import type { MatchCatalogue, NotebookNote, Product } from "@goldilocks/shared-types"
import { useNotebookApi } from "@/api/notebook.api"
import { useMarketData } from "@/hooks/use-market-data.hook"
import { queryKeys } from "@/lib/query-keys"
import { catalogueFrom } from "./note-model"
import { createNoteSession, type NoteSession } from "./note-session"

/** The window's open notes and the product list the text is read against. */
export function useNotebook() {
    const api = useNotebookApi()
    const queryClient = useQueryClient()
    // Not everyone with the notebook may see prices: the window says so instead of a toast.
    const { products: market, error: marketError } = useMarketData({ quiet: true, silentErrors: true })
    const products: readonly Product[] = React.useMemo(() => market ?? [], [market])
    const catalogue = React.useMemo(() => catalogueFrom(products), [products])

    // Sessions outlive renders and views; they read the latest api and catalogue through this ref.
    const latest = React.useRef<{ api: typeof api; catalogue: MatchCatalogue }>({ api, catalogue })
    React.useEffect(() => {
        latest.current = { api, catalogue }
    })

    const sessions = React.useRef<NoteSession[]>([])
    const open = React.useCallback(
        (note?: NotebookNote) => {
            const held = note && sessions.current.find((s) => s.getState().id === note.id)
            if (held) return held
            const session = createNoteSession({
                note,
                api: {
                    create: (body) => latest.current.api.create(body),
                    update: (id, body) => latest.current.api.update(id, body),
                    remove: (id) => latest.current.api.remove(id),
                },
                catalogue: () => latest.current.catalogue,
                onSaved: () => void queryClient.invalidateQueries({ queryKey: queryKeys.notebook.all }),
            })
            sessions.current.push(session)
            return session
        },
        [queryClient],
    )

    const [current, setCurrent] = React.useState<NoteSession>(() => open())

    const show = React.useCallback((session: NoteSession) => {
        sessions.current.forEach((s) => s.flush())
        setCurrent(session)
    }, [])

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
            const held = sessions.current.find((s) => s.getState().id === id)
            show(held ?? open(await latest.current.api.get(id)))
        },
        [open, show],
    )

    const deleteNote = React.useCallback(
        async (session: NoteSession) => {
            await session.remove()
            sessions.current = sessions.current.filter((s) => s !== session)
            setCurrent(open())
        },
        [open],
    )

    const handOver = React.useCallback(
        async (session: NoteSession, toUserId: string) => {
            await session.handOver((id) => latest.current.api.handOver(id, toUserId))
            sessions.current = sessions.current.filter((s) => s !== session)
            setCurrent(open())
        },
        [open],
    )

    const sessionFor = React.useCallback((id: number) => sessions.current.find((s) => s.getState().id === id), [])

    React.useEffect(() => {
        const warn = (event: BeforeUnloadEvent) => {
            if (!sessions.current.some((s) => s.pending())) return
            sessions.current.forEach((s) => s.flush())
            event.preventDefault()
        }
        const retry = () => sessions.current.forEach((s) => s.flush())
        window.addEventListener("beforeunload", warn)
        window.addEventListener("online", retry)
        return () => {
            window.removeEventListener("beforeunload", warn)
            window.removeEventListener("online", retry)
        }
    }, [])

    const pricesUnavailable = !!marketError && products.length === 0

    return { current, newNote, openNote, deleteNote, handOver, sessionFor, products, catalogue, pricesUnavailable }
}
