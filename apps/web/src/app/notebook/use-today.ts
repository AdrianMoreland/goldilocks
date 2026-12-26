/** What the Notebook's Today view and the Today home page (`preview.v17`) share, apart from markup. */
import { useQuery } from "@tanstack/react-query"
import { useNotebookApi } from "@/api/notebook.api"
import { useAuth } from "@/contexts/auth-context"
import { queryKeys } from "@/lib/query-keys"

export const openClass =
    "focus-visible:ring-ring flex min-w-0 flex-1 flex-col items-start gap-0.5 rounded-sm text-left outline-none focus-visible:ring-2"

/** This person's own open to-dos, appointments and waiting quotes. Notes are private, so it is only ever theirs. */
export function useTodayQuery() {
    const api = useNotebookApi()
    const { user } = useAuth()
    return useQuery({
        queryKey: queryKeys.notebook.today(user?.id ?? ""),
        queryFn: () => api.today(),
        gcTime: 0,
        // The window stays open for days: times pass and to-dos get added elsewhere.
        refetchInterval: 60_000,
    })
}
