import * as React from "react"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { useNotebookApi } from "@/api/notebook.api"
import { useAuth } from "@/contexts/auth-context"
import { queryKeys } from "@/lib/query-keys"
import { pickStatus } from "./note-model"
import type { NoteSession } from "./note-session"

/** Quotes close themselves when the imported trade sheet shows them paid: asked on opening, then every ten minutes. */
export function useClosePaid(sessionFor: (noteId: number) => NoteSession | undefined, onClosed: (message: string) => void) {
    const api = useNotebookApi()
    const queryClient = useQueryClient()
    const { user } = useAuth()
    const closed = useQuery({
        queryKey: queryKeys.notebookClosePaid(user?.id ?? ""),
        queryFn: () => api.closePaid(),
        refetchInterval: 10 * 60_000,
        refetchOnWindowFocus: false,
        gcTime: 0,
    }).data?.noteIds

    React.useEffect(() => {
        if (!closed?.length) return
        // A note held by this window would otherwise save its old status over the new one.
        closed.forEach((id) => sessionFor(id)?.change((d) => pickStatus(d.corrections, "quote", "won")))
        void queryClient.invalidateQueries({ queryKey: queryKeys.notebook.all })
        onClosed(`${closed.length === 1 ? "A quote was" : `${closed.length} quotes were`} marked won: the trade sheet shows payment.`)
    }, [closed, sessionFor, onClosed, queryClient])
}
