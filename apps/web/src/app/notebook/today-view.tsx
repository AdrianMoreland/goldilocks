import * as React from "react"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import type { MatchCatalogue, NotebookNoteSummary, NotebookTodayTask } from "@goldilocks/shared-types"
import { useNotebookApi } from "@/api/notebook.api"
import { Button } from "@/components/ui/button"
import { useAuth } from "@/contexts/auth-context"
import { queryKeys } from "@/lib/query-keys"
import { controlClass } from "./card-fields"
import { formatDue, isoToDue, STATUS_LABELS, TYPE_LABELS } from "./note-model"
import type { NoteSession } from "./note-session"
import { RecapLink } from "./recap-link"
import { appointmentWhen, formatTarget, groupTasks, quickTask, shortDay, tickInSession, waitingTotal } from "./today-model"
import { useCanSeeStock } from "./use-stock"
import { useDay } from "./use-day"

const euro = new Intl.NumberFormat("en-IE", { style: "currency", currency: "EUR" })
const preview = (text: string) => text.split("\n").filter((l) => l.trim()).slice(0, 3).join(" · ") || "Empty note"
const clock = (iso: string) => new Date(iso).toLocaleTimeString("en-IE", { hour: "2-digit", minute: "2-digit" })
const openClass =
    "focus-visible:ring-ring flex min-w-0 flex-1 flex-col items-start gap-0.5 rounded-sm text-left outline-none focus-visible:ring-2"

/** To-dos and call-backs by time, appointments, and quotes waiting for an answer. Unfinished items stay until done. */
export function TodayView({
    catalogue,
    sessionFor,
    onOpen,
    narrow,
}: {
    catalogue: MatchCatalogue
    /** The note as this window holds it, if it does. */
    sessionFor: (noteId: number) => NoteSession | undefined
    onOpen: (noteId: number) => Promise<void>
    /** The panel beside a page (`preview.v13`), where a phone's thumb needs more room. */
    narrow?: boolean
}) {
    const api = useNotebookApi()
    const queryClient = useQueryClient()
    const { user } = useAuth()
    const [ticked, setTicked] = React.useState<ReadonlySet<number>>(new Set())
    const [ticking, setTicking] = React.useState<NoteSession | null>(null)
    const [error, setError] = React.useState<string | null>(null)

    const today = useQuery({
        queryKey: queryKeys.notebook.today(user?.id ?? ""),
        queryFn: () => api.today(),
        gcTime: 0,
        // The window stays open for days: times pass and to-dos get added elsewhere.
        refetchInterval: 60_000,
    })
    // Prices move and stock is re-imported while the window is open.
    const targets = useQuery({
        queryKey: queryKeys.notebook.targets(user?.id ?? ""),
        queryFn: () => api.targets(),
        refetchInterval: 60_000,
    })
    const canSeeStock = useCanSeeStock()
    const requested = useQuery({
        queryKey: queryKeys.notebook.requested(user?.id ?? ""),
        queryFn: () => api.requested(),
        enabled: canSeeStock,
        refetchInterval: 5 * 60_000,
    })
    const wanted = targets.data ?? []
    const missing = (canSeeStock && requested.data) || []
    useDay()
    const refresh = () => void queryClient.invalidateQueries({ queryKey: queryKeys.notebook.all })

    const open = (noteId: number) => {
        setError(null)
        onOpen(noteId).catch(() => setError("That note could not be opened."))
    }

    const tick = async (task: NotebookTodayTask) => {
        setError(null)
        setTicked((ids) => new Set(ids).add(task.id))
        const held = sessionFor(task.noteId)
        if (held && tickInSession(held, task.id, catalogue)) return setTicking(held)
        try {
            await api.updateTask(task.id, { done: true })
            refresh()
        } catch {
            setTicked((ids) => new Set([...ids].filter((id) => id !== task.id)))
            setError("That to-do could not be ticked.")
        }
    }

    const groups = groupTasks(today.data?.tasks ?? [])
    const taskList = (title: string, tasks: NotebookTodayTask[]) =>
        tasks.length > 0 && (
            <Section title={title}>
                {tasks.map((task) => {
                    const due = isoToDue(task.dueAt)
                    return (
                        <li key={task.id} className="hover:bg-muted/50 flex items-start gap-3 p-2">
                            {/* In the panel on a phone the label gives the tick 44px to press without drawing it bigger. */}
                            <label className={narrow ? "max-md:-my-2 max-md:flex max-md:size-[44px] max-md:shrink-0 max-md:items-start max-md:justify-center max-md:pt-2" : "contents"}>
                                <input
                                    type="checkbox"
                                    className="accent-primary mt-1 size-4 shrink-0"
                                    aria-label={`Done: ${task.text}`}
                                    checked={ticked.has(task.id)}
                                    disabled={ticked.has(task.id)}
                                    onChange={() => void tick(task)}
                                />
                            </label>
                            <button type="button" className={openClass} onClick={() => open(task.noteId)}>
                                <span className={ticked.has(task.id) ? "text-muted-foreground text-sm line-through" : "text-sm"}>
                                    {task.text || "Untitled to-do"}
                                </span>
                                <span className="text-muted-foreground text-xs tabular-nums">
                                    {[due && formatDue(due), task.noteType !== "task" && TYPE_LABELS[task.noteType], task.contactName]
                                        .filter(Boolean)
                                        .join(" · ")}
                                </span>
                            </button>
                            <RecapLink task={task.text} narrow={narrow} />
                        </li>
                    )
                })}
            </Section>
        )

    const noteList = <T extends NotebookNoteSummary>(title: string, notes: T[], meta: (note: T) => string) =>
        notes.length > 0 && (
            <Section title={title}>
                {notes.map((note) => (
                    <li key={note.id} className="hover:bg-muted/50 flex p-2">
                        <button type="button" className={openClass} onClick={() => open(note.id)}>
                            <span className="w-full truncate text-sm font-medium">{note.contact?.name ?? preview(note.text)}</span>
                            <span className="text-muted-foreground text-xs tabular-nums">{meta(note)}</span>
                            {note.contact?.name && <span className="text-muted-foreground w-full truncate text-xs">{preview(note.text)}</span>}
                        </button>
                    </li>
                ))}
            </Section>
        )

    const nothing =
        today.data &&
        !today.data.tasks.length &&
        !today.data.collections.length &&
        !today.data.waitingQuotes.length &&
        !wanted.length &&
        !missing.length

    return (
        <div className="flex min-h-0 flex-1 flex-col">
            <QuickAdd catalogue={catalogue} onAdded={refresh} />
            <div className="min-h-0 flex-1 overflow-y-auto p-4">
                {error && <p role="alert" className="text-destructive mb-2 text-sm">{error}</p>}
                {ticking && <SaveNotice session={ticking} />}
                {today.isPending ? (
                    <p className="text-muted-foreground text-sm">Loading…</p>
                ) : !today.data ? (
                    <div className="flex items-center gap-2 text-sm">
                        <span role="alert">Today could not be loaded.</span>
                        <Button size="sm" variant="outline" onClick={() => void today.refetch()}>
                            Try again
                        </Button>
                    </div>
                ) : nothing ? (
                    <p className="text-muted-foreground text-sm">Nothing waiting.</p>
                ) : (
                    <>
                        {taskList("Carried over", groups.carried)}
                        {taskList("To-dos and call-backs", groups.today)}
                        {noteList("Appointments", today.data.collections, (n) =>
                            [appointmentWhen(n.id, today.data.tasks), STATUS_LABELS[n.status], `noted ${shortDay(n.createdAt)}`].filter(Boolean).join(" · "),
                        )}
                        {wanted.length > 0 && (
                            <Section title="Target prices">
                                {[...wanted].sort((a, b) => Number(b.reached) - Number(a.reached)).map((t) => (
                                    <li key={t.noteId} className="hover:bg-muted/50 flex p-2">
                                        <button type="button" className={openClass} onClick={() => open(t.noteId)}>
                                            <span className="text-sm font-medium">
                                                {t.reached ? "Reached: " : ""}
                                                {t.contactName ?? "No name"}
                                            </span>
                                            <span className="text-muted-foreground text-xs tabular-nums">
                                                {formatTarget(t)}
                                                {t.spot === null
                                                    ? " · no spot price"
                                                    : ` · spot ${euro.format(t.spot)}${t.spotAt ? ` from ${shortDay(t.spotAt)} ${clock(t.spotAt)}` : ""}`}
                                            </span>
                                        </button>
                                    </li>
                                ))}
                            </Section>
                        )}
                        {noteList("Quotes with no answer", today.data.waitingQuotes, (n) => {
                            const quote = n.latestQuote
                            const total = waitingTotal(n)
                            return [TYPE_LABELS[n.type], total !== null && euro.format(total), quote?.sentAt && `sent ${shortDay(quote.sentAt)}`]
                                .filter(Boolean)
                                .join(" · ")
                        })}
                        {taskList("Later", groups.later)}
                        {missing.length > 0 && (
                            <Section title="Asked for, not in stock">
                                {missing.map((item) => (
                                    <li key={item.productId} className="hover:bg-muted/50 flex p-2">
                                        <button type="button" className={openClass} onClick={() => open(item.noteId)}>
                                            <span className="text-sm font-medium">{item.product}</span>
                                            <span className="text-muted-foreground text-xs tabular-nums">
                                                {item.quantity} asked for in {item.notes} {item.notes === 1 ? "note" : "notes"} · last {shortDay(item.lastAsked)}
                                            </span>
                                        </button>
                                    </li>
                                ))}
                            </Section>
                        )}
                    </>
                )}
            </div>
        </div>
    )
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
    return (
        <section className="mb-4">
            <h2 className="text-muted-foreground mb-1 text-xs font-semibold">{title}</h2>
            <ul className="border-border divide-border divide-y rounded-md border">{children}</ul>
        </section>
    )
}

/** A tick on a held note is saved by the note itself, which retries; this says so while it has not gone through. */
function SaveNotice({ session }: { session: NoteSession }) {
    const { saveState } = React.useSyncExternalStore(session.subscribe, session.getState)
    if (saveState !== "failed") return null
    return <p role="alert" className="text-destructive mb-2 text-sm">Not saved. Trying again.</p>
}

function QuickAdd({ catalogue, onAdded }: { catalogue: MatchCatalogue; onAdded: () => void }) {
    const api = useNotebookApi()
    const [text, setText] = React.useState("")
    const [saving, setSaving] = React.useState(false)
    const [problem, setProblem] = React.useState<string | null>(null)

    const add = async (event: React.FormEvent) => {
        event.preventDefault()
        const task = quickTask(text, catalogue)
        if (!task || saving) return
        if ("warnings" in task) {
            return setProblem("That looks like a card, bank or ID number. Please remove it: notes are not the place for it.")
        }
        setProblem(null)
        setSaving(true)
        try {
            await api.create(task.body)
            // Only what was saved is cleared: anything typed meanwhile stays.
            setText((now) => (now === text ? "" : now))
            onAdded()
        } catch {
            setProblem("Not saved. Try again.")
        }
        setSaving(false)
    }

    return (
        <form className="border-border flex flex-wrap items-center gap-2 border-b p-4" onSubmit={(e) => void add(e)}>
            <input
                aria-label="New to-do"
                placeholder="New to-do, for example: order pouches tomorrow 3pm"
                className={`${controlClass} min-w-48 flex-1`}
                maxLength={500}
                value={text}
                onChange={(e) => setText(e.target.value)}
            />
            <Button type="submit" size="sm" disabled={saving || !text.trim()}>
                Add to-do
            </Button>
            {problem && <p role="alert" className="text-destructive w-full text-sm">{problem}</p>}
        </form>
    )
}
