/** What the Today view shows and writes, apart from its markup. Pure but for the note session it ticks through. */
import type { MatchCatalogue, NotebookNoteCreate, NotebookTargetPrice, NotebookTodayTask, NoteWarning } from "@goldilocks/shared-types"
import { noteBody } from "./note-body"
import { formatDue, isoToDue, mergeTasks, readNote } from "./note-model"
import type { NoteSession } from "./note-session"

export interface TaskGroups {
    /** Due before today and still not done. */
    carried: NotebookTodayTask[]
    /** Due today, or with no time at all. */
    today: NotebookTodayTask[]
    later: NotebookTodayTask[]
}

/** Splits the open to-dos by the person's own calendar day. The order they arrive in (by time, undated last) is kept. */
export function groupTasks(tasks: readonly NotebookTodayTask[], now = new Date()): TaskGroups {
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
    const end = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime()
    const groups: TaskGroups = { carried: [], today: [], later: [] }
    for (const task of tasks) {
        const due = task.dueAt ? Date.parse(task.dueAt) : null
        groups[due === null ? "today" : due < start ? "carried" : due < end ? "today" : "later"].push(task)
    }
    return groups
}

export const shortDay = (iso: string) => new Date(iso).toLocaleDateString("en-IE", { weekday: "short", day: "numeric", month: "short" })

export const formatTarget = ({ metalType, direction, price }: NotebookTargetPrice) =>
    `${metalType.toLowerCase()} ${direction} ${new Intl.NumberFormat("en-IE", { style: "currency", currency: "EUR" }).format(price)}`

/** The day and time of an appointment: that of its note's first open to-do that has one. Empty when none does. */
export function appointmentWhen(noteId: number, tasks: readonly NotebookTodayTask[], now = new Date()): string {
    const due = isoToDue(tasks.find((t) => t.noteId === noteId && t.dueAt)?.dueAt ?? null)
    return due ? formatDue(due, now) : ""
}

export type QuickTask = { body: NotebookNoteCreate } | { warnings: NoteWarning[] } | null

/**
 * The note a quick-added to-do is saved as: the same one the Write view would save for a `task` note, so it reads the
 * same when opened. Null when nothing was typed; refused when the line holds a card, bank or ID number.
 */
export function quickTask(input: string, catalogue: MatchCatalogue, now = new Date()): QuickTask {
    const text = `task\n${input.trim()}`
    const parsed = readNote(text, {}, catalogue, now)
    if (parsed.warnings.length > 0) return { warnings: parsed.warnings }
    if (parsed.todos.length === 0) return null
    return { body: noteBody({ text, corrections: {}, ticks: {}, status: null, tasks: [] }, parsed) }
}

/**
 * Ticks a to-do of a note this window already holds through that note's own autosave, so that its next save cannot
 * undo the tick. False when the note no longer reads that to-do.
 */
export function tickInSession(session: NoteSession, taskId: number, catalogue: MatchCatalogue): boolean {
    const { draft, writtenAt } = session.getState()
    const parsed = readNote(draft.text, draft.corrections, catalogue, writtenAt)
    const row = mergeTasks(parsed.todos, draft.tasks, draft.ticks, draft.corrections).find((r) => r.id === taskId)
    if (!row) return false
    session.change((d) => ({ ticks: { ...d.ticks, [row.key]: true } }))
    session.flush()
    return true
}
