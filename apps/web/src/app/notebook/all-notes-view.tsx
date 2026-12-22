import * as React from "react"
import { useInfiniteQuery } from "@tanstack/react-query"
import { X } from "lucide-react"
import {
    NOTEBOOK_STATUSES,
    NotebookNoteTypeEnum,
    NotebookStatusEnum,
    type NotebookContact,
    type NotebookNoteSummary,
} from "@goldilocks/shared-types"
import { useNotebookApi } from "@/api/notebook.api"
import { Button } from "@/components/ui/button"
import { useAuth } from "@/contexts/auth-context"
import { queryKeys } from "@/lib/query-keys"
import { controlClass } from "./card-fields"
import { STATUS_LABELS, TYPE_LABELS } from "./note-model"

const PAGE = 50

export interface NoteFilters {
    q: string
    type: string
    status: string
    /** "All notes of this person". */
    contact: NotebookContact | null
}

export const NO_FILTERS: NoteFilters = { q: "", type: "", status: "", contact: null }

const dayOf = (iso: string) =>
    new Date(iso).toLocaleDateString("en-IE", { weekday: "long", day: "numeric", month: "long", year: "numeric" })

export function groupByDay(rows: readonly NotebookNoteSummary[]): [string, NotebookNoteSummary[]][] {
    const days = new Map<string, NotebookNoteSummary[]>()
    for (const row of rows) {
        const day = dayOf(row.createdAt)
        days.set(day, [...(days.get(day) ?? []), row])
    }
    return [...days]
}

export function AllNotesView({
    filters,
    onFilters,
    onOpen,
}: {
    filters: NoteFilters
    onFilters: (filters: NoteFilters) => void
    onOpen: (id: number) => Promise<void>
}) {
    const api = useNotebookApi()
    const { user } = useAuth()
    const [failed, setFailed] = React.useState(false)
    const type = NotebookNoteTypeEnum.safeParse(filters.type).data
    const status = NotebookStatusEnum.safeParse(filters.status).data
    const q = React.useDeferredValue(filters.q.trim())
    const contactId = filters.contact?.id

    // The search words stay in memory and travel in the request body.
    const notes = useInfiniteQuery({
        queryKey: [...queryKeys.notebook.lists(user?.id ?? ""), q, type, status, contactId],
        queryFn: ({ pageParam }) =>
            api.search({
                ...(q ? { q: q.slice(0, 200) } : {}),
                ...(type ? { type } : {}),
                ...(status ? { status } : {}),
                ...(contactId ? { contactId } : {}),
                limit: PAGE,
                offset: pageParam,
            }),
        initialPageParam: 0,
        getNextPageParam: (last, pages) => {
            const loaded = pages.reduce((n, p) => n + p.rows.length, 0)
            return last.rows.length && loaded < last.total ? loaded : undefined
        },
        gcTime: 0,
    })
    const rows = notes.data?.pages.flatMap((p) => p.rows) ?? []
    const statuses = type ? NOTEBOOK_STATUSES[type] : NotebookStatusEnum.options

    return (
        <div className="flex min-h-0 flex-1 flex-col">
            <div className="border-border flex flex-wrap items-center gap-2 border-b p-4">
                <input
                    type="search"
                    aria-label="Search notes"
                    placeholder="Name, phone, product or text"
                    className={`${controlClass} min-w-48 flex-1`}
                    value={filters.q}
                    onChange={(e) => onFilters({ ...filters, q: e.target.value })}
                />
                <select
                    aria-label="Type"
                    className={controlClass}
                    value={filters.type}
                    onChange={(e) => onFilters({ ...filters, type: e.target.value, status: "" })}
                >
                    <option value="">All types</option>
                    {NotebookNoteTypeEnum.options.map((t) => (
                        <option key={t} value={t}>
                            {TYPE_LABELS[t]}
                        </option>
                    ))}
                </select>
                <select
                    aria-label="Status"
                    className={controlClass}
                    value={filters.status}
                    onChange={(e) => onFilters({ ...filters, status: e.target.value })}
                >
                    <option value="">All statuses</option>
                    {statuses.map((s) => (
                        <option key={s} value={s}>
                            {STATUS_LABELS[s]}
                        </option>
                    ))}
                </select>
                {filters.contact && (
                    <Button size="sm" variant="outline" onClick={() => onFilters({ ...filters, contact: null })} aria-label="Show everyone">
                        {filters.contact.name ?? filters.contact.phone ?? filters.contact.email}
                        <X className="size-3.5" />
                    </Button>
                )}
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto p-4">
                {failed && <p role="alert" className="text-destructive mb-2 text-sm">That note could not be opened.</p>}
                {notes.isError ? (
                    <div className="flex items-center gap-2 text-sm">
                        <span role="alert">Notes could not be loaded.</span>
                        <Button size="sm" variant="outline" onClick={() => void notes.refetch()}>
                            Try again
                        </Button>
                    </div>
                ) : notes.isPending ? (
                    <p className="text-muted-foreground text-sm">Loading…</p>
                ) : rows.length === 0 ? (
                    <p className="text-muted-foreground text-sm">No notes found.</p>
                ) : (
                    groupByDay(rows).map(([day, list]) => (
                        <section key={day} className="mb-4">
                            <h2 className="text-muted-foreground mb-1 text-xs font-semibold">{day}</h2>
                            <ul className="border-border divide-border divide-y rounded-md border">
                                {list.map((note) => (
                                    <li key={note.id} className="hover:bg-muted/50 flex items-start gap-2 p-2">
                                        <button
                                            type="button"
                                            className="focus-visible:ring-ring flex min-w-0 flex-1 flex-col items-start gap-0.5 rounded-sm text-left outline-none focus-visible:ring-2"
                                            onClick={() => {
                                                setFailed(false)
                                                onOpen(note.id).catch(() => setFailed(true))
                                            }}
                                        >
                                            <span className="text-muted-foreground text-xs tabular-nums">
                                                {new Date(note.createdAt).toLocaleTimeString("en-IE", { hour: "2-digit", minute: "2-digit" })}
                                                {" · "}
                                                {TYPE_LABELS[note.type]} · {STATUS_LABELS[note.status]}
                                                {note.openTasks > 0 && ` · ${note.openTasks} to do`}
                                            </span>
                                            <span className="w-full truncate text-sm">
                                                {note.text.split("\n").filter((l) => l.trim()).slice(0, 3).join(" · ") || "Empty note"}
                                            </span>
                                        </button>
                                        {note.contact?.name && (
                                            <button
                                                type="button"
                                                className="max-w-40 shrink-0 truncate text-sm font-medium underline-offset-2 hover:underline"
                                                title="All notes for this person"
                                                onClick={() => onFilters({ ...NO_FILTERS, contact: note.contact })}
                                            >
                                                {note.contact.name}
                                            </button>
                                        )}
                                    </li>
                                ))}
                            </ul>
                        </section>
                    ))
                )}
                {notes.hasNextPage && (
                    <Button variant="outline" size="sm" disabled={notes.isFetchingNextPage} onClick={() => void notes.fetchNextPage()}>
                        Show older notes
                    </Button>
                )}
            </div>
        </div>
    )
}
