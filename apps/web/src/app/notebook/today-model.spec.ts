import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { NotebookNote, NotebookNoteUpdate, NotebookTodayTask, NotebookWaitingQuote } from "@goldilocks/shared-types"
import { feeQuote } from "@/lib/card-fee"
import { createNoteSession, type NoteSessionApi } from "./note-session"
import { groupTasks, quickTask, tickInSession, appointmentWhen, waitingTotal } from "./today-model"

const catalogue = { pricing: [] }
const at = (day: number, hour: number) => new Date(2026, 11, day, hour).toISOString()

const task = (id: number, dueAt: string | null): NotebookTodayTask => ({
    id,
    text: `to-do ${id}`,
    dueAt,
    done: false,
    noteId: id,
    noteType: "task",
    contactName: null,
})

const reply = (id: number, body: NotebookNoteUpdate): NotebookNote => ({
    id,
    type: body.type ?? "note",
    status: body.status ?? "open",
    text: body.text ?? "",
    corrections: body.corrections ?? null,
    contact: null,
    customer: null,
    tasks: (body.tasks ?? []).map((t, i) => ({ id: t.id ?? 100 + i, text: t.text, dueAt: t.dueAt ?? null, done: !!t.done })),
    quotes: [],
    createdAt: "2026-12-22T10:00:00.000Z",
    updatedAt: "2026-12-22T10:00:00.000Z",
})

describe("groupTasks", () => {
    it("carries over what was due before today and keeps undated to-dos in today", () => {
        const tasks = [task(1, at(20, 15)), task(2, at(22, 0)), task(3, at(22, 23)), task(4, at(23, 0)), task(5, null)]
        const groups = groupTasks(tasks, new Date(2026, 11, 22, 12))

        expect(groups.carried.map((t) => t.id)).toEqual([1])
        expect(groups.today.map((t) => t.id)).toEqual([2, 3, 5])
        expect(groups.later.map((t) => t.id)).toEqual([4])
    })
})

describe("quickTask", () => {
    const now = new Date(2026, 11, 22, 10)

    it("saves one to-do with its time, and no customer", () => {
        const result = quickTask("order pouches tomorrow 3pm", catalogue, now)

        expect(result).toMatchObject({
            body: {
                type: "task",
                status: "open",
                text: "task\norder pouches tomorrow 3pm",
                contact: { name: null, email: null, phone: null },
                tasks: [{ text: "order pouches", dueAt: at(23, 15), done: false }],
            },
        })
    })

    it("does nothing with an empty line", () => {
        expect(quickTask("   ", catalogue, now)).toBeNull()
    })

    it("refuses a line with a bank account number", () => {
        expect(quickTask("pay IE29 AIBK 9311 5212 3456 78", catalogue, now)).toMatchObject({ warnings: [{ kind: "IBAN" }] })
    })
})

describe("tickInSession", () => {
    beforeEach(() => void vi.useFakeTimers())
    afterEach(() => void vi.useRealTimers())

    it("saves the tick through the note on screen, and a later save keeps it", async () => {
        const api = {
            create: vi.fn<NoteSessionApi["create"]>(async (body) => reply(1, body)),
            update: vi.fn<NoteSessionApi["update"]>(async (id, body) => reply(id, body)),
            remove: vi.fn<NoteSessionApi["remove"]>(async () => {}),
        }
        const session = createNoteSession({
            api,
            catalogue: () => catalogue,
            onSaved: () => {},
            note: reply(1, { type: "task", text: "task\norder pouches", tasks: [{ text: "order pouches" }] }),
        })

        expect(tickInSession(session, 100, catalogue)).toBe(true)
        await vi.advanceTimersByTimeAsync(0)
        session.change((d) => ({ text: `${d.text}\nring the courier` }))
        await vi.advanceTimersByTimeAsync(1000)

        expect(api.update.mock.calls.map((c) => c[1].tasks?.[0])).toEqual([
            expect.objectContaining({ id: 100, done: true }),
            expect.objectContaining({ id: 100, done: true }),
        ])
    })

    it("leaves a to-do the note no longer reads", () => {
        const session = createNoteSession({
            api: { create: vi.fn(), update: vi.fn(), remove: vi.fn() },
            catalogue: () => catalogue,
            onSaved: () => {},
        })

        expect(tickInSession(session, 100, catalogue)).toBe(false)
    })
})

describe("appointmentWhen", () => {
    const task = (noteId: number, dueAt: string | null) =>
        ({ id: noteId, noteId, noteType: "collect" as const, contactName: null, text: "collect", dueAt, done: false })

    it("gives the day and time of the note's own to-do", () => {
        const now = new Date(2026, 11, 22, 9, 0)
        expect(appointmentWhen(2, [task(1, null), task(2, new Date(2026, 11, 23, 15, 0).toISOString())], now)).toBe("tomorrow 15:00")
        expect(appointmentWhen(1, [task(1, null)], now)).toBe("")
    })

    it("passes over an earlier call-back for the time of the visit", () => {
        const now = new Date(2026, 11, 22, 9, 0)
        const at = (day: number, hour: number) => new Date(2026, 11, day, hour, 0).toISOString()
        const ring = { ...task(3, at(22, 10)), text: "ring him" }
        const collect = { ...task(3, at(23, 14)), text: "collect" }
        expect(appointmentWhen(3, [ring, collect], now)).toBe("tomorrow 14:00")
        expect(appointmentWhen(3, [{ ...task(3, at(22, 12)), text: "bring ID" }, collect], now)).toBe("tomorrow 14:00")
        expect(appointmentWhen(3, [ring], now)).toBe("")
    })
})

describe("waitingTotal", () => {
    const line = { productId: 1, product: "Test bar", metalType: "GOLD" as const, weight: 10, quantity: 3, percent: 3.5, spot: 3000, unitPrice: 100.1, lineTotal: 300.3 }
    const waiting = (side: "buying" | "selling", corrections: NotebookWaitingQuote["corrections"]): NotebookWaitingQuote => ({
        id: 1,
        type: "quote",
        status: "sent",
        text: "",
        contact: null,
        openTasks: 0,
        createdAt: at(20, 9),
        updatedAt: at(20, 9),
        corrections,
        latestQuote: { id: 1, noteId: 1, version: 1, side, total: 300.3, createdAt: at(20, 9), sentAt: at(20, 9), lines: [line] },
    })

    it("adds the card/cash fee when the note has it on, as the quote does", () => {
        const note = waiting("buying", { "card-fee": "on" })
        expect(waitingTotal(note)).toBe(feeQuote(note.latestQuote!).total)
        expect(waitingTotal(note)).toBeGreaterThan(300.3)
    })

    it("keeps the saved total with the fee off, and on a buyback", () => {
        expect(waitingTotal(waiting("buying", null))).toBe(300.3)
        expect(waitingTotal(waiting("selling", { "card-fee": "on" }))).toBe(300.3)
        expect(waitingTotal({ ...waiting("buying", null), latestQuote: null })).toBeNull()
    })
})
