import type { NotebookCorrections, NotebookNoteUpdate, NotebookStatus, NotebookTask, ParsedNote } from "@goldilocks/shared-types"
import { NOTEBOOK_TEXT_MAX } from "@goldilocks/shared-types"
import { mergeTasks, statusFor, toTaskInputs } from "./note-model"

export interface NoteDraft {
    text: string
    corrections: NotebookCorrections
    /** To-do ticks made on the card, by the parser's key. */
    ticks: Readonly<Record<string, boolean>>
    /** The status held so far; null for a new note. */
    status: NotebookStatus | null
    /** The to-dos as last saved. */
    tasks: readonly NotebookTask[]
    /** Set for one save only: a contact of one's own that the person picked. */
    contactId?: number
    /** Set for one save only: a customer link the person confirmed (null removes it). */
    customerId?: number | null
}

/** What one save sends. Name, email and phone always go together; the ids only when the person just chose them. */
export function noteBody(draft: NoteDraft, parsed: ParsedNote): NotebookNoteUpdate {
    const type = parsed.type ?? "note"
    return {
        type,
        status: statusFor(type, draft.status, parsed.missing.length),
        text: draft.text.slice(0, NOTEBOOK_TEXT_MAX),
        corrections: draft.corrections,
        ...(draft.contactId ? { contactId: draft.contactId } : {}),
        contact: {
            name: parsed.name?.slice(0, 200) ?? null,
            email: parsed.email?.slice(0, 254) ?? null,
            phone: parsed.phone?.slice(0, 40) ?? null,
            ...(draft.customerId !== undefined ? { customerId: draft.customerId } : {}),
        },
        tasks: toTaskInputs(mergeTasks(parsed.todos, draft.tasks, draft.ticks, draft.corrections)),
    }
}
