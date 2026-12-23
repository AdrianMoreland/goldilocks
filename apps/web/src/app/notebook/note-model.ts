import type {
    MatchCatalogue,
    NotebookCorrections,
    NotebookNoteType,
    NotebookStatus,
    NotebookTask,
    NotebookTaskInput,
    NoteCorrections,
    NoteDue,
    NoteProductCorrection,
    NoteTodo,
    NoteTodoCorrection,
    ParsedNote,
    Product,
} from "@goldilocks/shared-types"
import { NOTEBOOK_STATUSES, parseNote } from "@goldilocks/shared-types"

/** Turns what is on screen into what the API stores, and back. Pure. */

export function catalogueFrom(products: readonly Product[]): MatchCatalogue {
    return {
        pricing: products.map((p) => ({ id: p.id, sku: p.sku, name: p.name, metal: p.metalType, category: p.category })),
    }
}

// --- corrections -------------------------------------------------------------------------------

/** The API caps a correction key at 64 characters; a longer item key is stored by its hash. */
export function storedKey(itemKey: string): string {
    if (itemKey.length <= 64) return itemKey
    let hash = 0x811c9dc5
    for (let i = 0; i < itemKey.length; i++) hash = Math.imul(hash ^ itemKey.charCodeAt(i), 0x01000193)
    return `${itemKey.slice(0, 2)}${(hash >>> 0).toString(36)}:${itemKey.slice(-40)}`
}

const FIELDS = ["type", "name", "email", "phone", "payment"] as const

function readJson<T>(value: string | null | undefined): T | undefined {
    if (!value) return undefined
    try {
        return JSON.parse(value) as T
    } catch {
        return undefined
    }
}

/** Reads the note with a person's stored corrections applied. They always win over later typing. */
export function readNote(text: string, corrections: NotebookCorrections, catalogue: MatchCatalogue, writtenAt: Date): ParsedNote {
    const fields: NoteCorrections = {}
    for (const field of FIELDS) {
        if (corrections[field] !== undefined) Object.assign(fields, { [field]: corrections[field] })
    }
    // The type changes how the lines are read, so the item keys come from a reading that already has it.
    const base = parseNote(text, { catalogue, now: writtenAt, corrections: fields })
    const products: Record<string, NoteProductCorrection> = {}
    for (const item of base.products) {
        const fix = readJson<NoteProductCorrection>(corrections[storedKey(item.key)])
        if (fix) products[item.key] = fix
    }
    const todos: Record<string, NoteTodoCorrection> = {}
    for (const item of base.todos) {
        const fix = readJson<NoteTodoCorrection>(corrections[storedKey(item.key)])
        if (fix) todos[item.key] = fix
    }
    return parseNote(text, { catalogue, now: writtenAt, corrections: { ...fields, products, todos } })
}

/** Merges one change to a product or to-do into the stored corrections. */
export function correctItem(
    corrections: NotebookCorrections,
    itemKey: string,
    change: NoteProductCorrection | NoteTodoCorrection,
): NotebookCorrections {
    const key = storedKey(itemKey)
    return { ...corrections, [key]: JSON.stringify({ ...readJson<object>(corrections[key]), ...change }) }
}

// --- days and times ----------------------------------------------------------------------------

/** A date field reports the years 0002, 0020 and 0202 while 2026 is being typed; those are not days yet. */
export const isCompleteDay = (day: string): boolean => Number(day.slice(0, day.indexOf("-"))) >= 2000

const pad = (n: number) => String(n).padStart(2, "0")

/** A day with no time is stored as local midnight. */
export function dueToIso(due: NoteDue | null): string | null {
    if (!due) return null
    const [y, m, d] = due.date.split("-").map(Number)
    const [h, min] = (due.time ?? "00:00").split(":").map(Number)
    return new Date(y!, m! - 1, d!, h!, min!).toISOString()
}

export function isoToDue(iso: string | null): NoteDue | null {
    if (!iso) return null
    const at = new Date(iso)
    const time = `${pad(at.getHours())}:${pad(at.getMinutes())}`
    return { date: `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}`, time: time === "00:00" ? null : time }
}

export function formatDue(due: NoteDue, now = new Date()): string {
    const [y, m, d] = due.date.split("-").map(Number)
    const day = new Date(y!, m! - 1, d!)
    const days = Math.round((day.getTime() - new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) / 86_400_000)
    const label =
        days === 0 ? "today" : days === 1 ? "tomorrow" : days === -1 ? "yesterday"
        : day.toLocaleDateString("en-IE", { weekday: "short", day: "numeric", month: "short" })
    return due.time ? `${label} ${due.time}` : label
}

// --- to-dos ------------------------------------------------------------------------------------

export interface TaskRow {
    /** The parser's key, or `task:<id>` for a saved to-do the text no longer reads. */
    key: string
    id?: number
    text: string
    dueAt: string | null
    done: boolean
}

/**
 * The note's to-dos as read now, each keeping the saved id and tick of the to-do it was. Matched by wording first;
 * a changed line then takes over the unmatched one at the same position, and its tick only when it is a rewording.
 */
export function mergeTasks(
    todos: readonly NoteTodo[],
    saved: readonly NotebookTask[],
    ticks: Readonly<Record<string, boolean>>,
    corrections: NotebookCorrections = {},
): TaskRow[] {
    const free = new Set(saved.map((_, i) => i))
    const match = todos.map((todo) => {
        const i = [...free].find((n) => saved[n]!.text === todo.text.slice(0, 500))
        if (i !== undefined) free.delete(i)
        return i
    })
    return todos.map((todo, position) => {
        let i = match[position]
        if (i === undefined && todos.length === saved.length && free.has(position)) {
            free.delete(position)
            i = position
        }
        const was = i === undefined ? undefined : saved[i]
        const text = todo.text.slice(0, 500)
        return {
            key: todo.key,
            ...(was ? { id: was.id } : {}),
            text,
            // A time set elsewhere (Today) stays when the line itself names none, unless a person cleared it.
            dueAt: dueToIso(todo.due) ?? (timeCleared(corrections, todo.key) ? null : (was?.dueAt ?? null)),
            done: ticks[todo.key] ?? (was !== undefined && isRewording(was.text, text) && was.done),
        }
    })
}

/** Mostly the same start and end: a typo fixed or a word added, not another to-do written over the line. */
function isRewording(was: string, now: string): boolean {
    const [short, long] = was.length < now.length ? [was, now] : [now, was]
    let start = 0
    while (start < short.length && short[start] === long[start]) start++
    let end = 0
    while (end < short.length - start && short[short.length - 1 - end] === long[long.length - 1 - end]) end++
    return start + end >= Math.max((short.length * 2) / 3, long.length / 2)
}

const timeCleared = (corrections: NotebookCorrections, key: string) =>
    readJson<NoteTodoCorrection>(corrections[storedKey(key)])?.due === null

export const toTaskInputs = (rows: readonly TaskRow[]): NotebookTaskInput[] =>
    rows.slice(0, 200).map(({ id, text, dueAt, done }) => ({ ...(id ? { id } : {}), text, dueAt, done }))

// --- type and status ---------------------------------------------------------------------------

export const TYPE_LABELS: Record<NotebookNoteType, string> = {
    quote: "Quote", buyback: "Buyback", collect: "Collection", task: "To-do", call: "Call", note: "Note",
}

export const STATUS_LABELS: Record<NotebookStatus, string> = {
    missing: "Missing details", ready: "Ready", sent: "Sent", won: "Won", lost: "Lost",
    check_safe: "Check safe", confirmed: "Confirmed", booked: "Booked", collected: "Collected",
    open: "Open", done: "Done",
}

/** A quote moves between "missing details" and "ready" by itself; every other status is the person's. */
export function statusFor(type: NotebookNoteType, current: NotebookStatus | null, missing: number): NotebookStatus {
    const allowed = NOTEBOOK_STATUSES[type]
    const held = current && allowed.includes(current) ? current : allowed[0]!
    if ((type === "quote" || type === "buyback") && (held === "missing" || held === "ready")) {
        return missing > 0 ? "missing" : "ready"
    }
    return held
}

/**
 * A status set by hand also fixes the type it belongs to, so later typing cannot turn the note into another type and
 * lose that status.
 */
export function pickStatus(corrections: NotebookCorrections, type: NotebookNoteType, status: NotebookStatus) {
    return { status, corrections: { ...corrections, type: type === "note" ? null : type } }
}
