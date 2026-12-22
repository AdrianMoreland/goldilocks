import { describe, expect, it } from "vitest"
import { noteBody, type NoteDraft } from "./note-body"
import { readNote } from "./note-model"

const draft = (text: string, extra: Partial<NoteDraft> = {}): NoteDraft => ({
    text,
    corrections: {},
    ticks: {},
    status: null,
    tasks: [],
    ...extra,
})
const body = (d: NoteDraft) => noteBody(d, readNote(d.text, d.corrections, { pricing: [] }, new Date(2026, 11, 22, 10)))

describe("noteBody", () => {
    it("sends the three contact details together and no ids", () => {
        const sent = body(draft("call\nJane Sample\n087 000 0000"))
        expect(sent.type).toBe("call")
        expect(sent.contact).toEqual({ name: "Jane Sample", email: null, phone: "087 000 0000" })
        expect(sent).not.toHaveProperty("contactId")
    })

    it("sends a customer link or unlink only when chosen", () => {
        expect(body(draft("call", { customerId: 7 })).contact?.customerId).toBe(7)
        expect(body(draft("call", { customerId: null })).contact?.customerId).toBeNull()
    })

    it("keeps naming a linked customer while the name is corrected, until unlinked", () => {
        const linked = (d: NoteDraft) => noteBody(d, readNote(d.text, d.corrections, { pricing: [] }, new Date(2026, 11, 22)), 7)
        expect(linked(draft("call\nJane Sampel")).contact?.customerId).toBe(7)
        expect(linked(draft("call\nJane Sample", { customerId: null })).contact?.customerId).toBeNull()
        expect(linked(draft("call\nJane Sample", { contactId: 3 })).contact).not.toHaveProperty("customerId")
    })

    it("turns each line of a task note into a to-do, keeping ticks", () => {
        const first = body(draft("task\npost the coins\ncount the safe"))
        expect(first.tasks).toHaveLength(2)
        const saved = first.tasks!.map((t, i) => ({ id: i + 1, text: t.text, dueAt: null, done: i === 0 }))
        const again = body(draft("task\ncount the safe\npost the coins", { tasks: saved }))
        expect(again.tasks).toEqual([
            { id: 2, text: "count the safe", dueAt: null, done: false },
            { id: 1, text: "post the coins", dueAt: null, done: true },
        ])
    })

    it("stays a plain note without a type word", () => {
        expect(body(draft("just a thought")).type).toBe("note")
    })
})
