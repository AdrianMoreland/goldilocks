import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { NotebookNote, NotebookNoteUpdate } from "@goldilocks/shared-types"
import { createNoteSession, type NoteSessionApi } from "./note-session"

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

function setup() {
    const api = {
        create: vi.fn<NoteSessionApi["create"]>(async (body) => reply(1, body)),
        update: vi.fn<NoteSessionApi["update"]>(async (id, body) => reply(id, body)),
        remove: vi.fn<NoteSessionApi["remove"]>(async () => {}),
    }
    return { api, session: createNoteSession({ api, catalogue: () => ({ pricing: [] }), onSaved: () => {} }) }
}

describe("note session", () => {
    beforeEach(() => void vi.useFakeTimers())
    afterEach(() => void vi.useRealTimers())

    it("creates once, then updates with the saved to-do ids", async () => {
        const { api, session } = setup()
        session.change(() => ({ text: "task\norder pouches" }))
        await vi.advanceTimersByTimeAsync(1000)
        session.change((d) => ({ text: `${d.text}\nring the courier` }))
        await vi.advanceTimersByTimeAsync(1000)

        expect(api.create).toHaveBeenCalledTimes(1)
        expect(api.update.mock.calls[0]![1].tasks?.map((t) => t.id)).toEqual([100, undefined])
        expect(session.pending()).toBe(false)
    })

    it("counts dates from the first typing, then from the server's createdAt", async () => {
        vi.setSystemTime(new Date("2026-12-21T09:00:00.000Z"))
        const { session } = setup()
        vi.setSystemTime(new Date("2026-12-22T09:59:00.000Z"))
        session.change(() => ({ text: "task" }))
        session.change((d) => ({ text: `${d.text}\nring tomorrow 3pm` }))
        expect(session.getState().writtenAt.toISOString()).toBe("2026-12-22T09:59:00.000Z")

        await vi.advanceTimersByTimeAsync(1000)
        expect(session.getState().writtenAt.toISOString()).toBe("2026-12-22T10:00:00.000Z")
    })

    it("keeps no empty note", async () => {
        const { api, session } = setup()
        session.change(() => ({ text: "x" }))
        session.change(() => ({ text: "" }))
        await vi.advanceTimersByTimeAsync(1000)
        expect(api.create).not.toHaveBeenCalled()
    })

    it("sends a confirmed customer link once", async () => {
        const { api, session } = setup()
        session.change(() => ({ text: "quote\nJane Sample", customerId: 7 }))
        await vi.advanceTimersByTimeAsync(1000)
        session.change((d) => ({ text: `${d.text}\n2 maples` }))
        await vi.advanceTimersByTimeAsync(1000)

        expect(api.create.mock.calls[0]![0].contact?.customerId).toBe(7)
        expect(api.update.mock.calls[0]![1].contact).not.toHaveProperty("customerId")
    })

    it("keeps saving when a delete fails", async () => {
        const { api, session } = setup()
        session.change(() => ({ text: "hello" }))
        await vi.advanceTimersByTimeAsync(1000)
        api.remove.mockRejectedValueOnce(new Error("offline"))
        await expect(session.remove()).rejects.toThrow("offline")
        session.change(() => ({ text: "hello again" }))
        await vi.advanceTimersByTimeAsync(1000)
        expect(api.update.mock.calls.at(-1)![1].text).toBe("hello again")
    })

    it("counts a note the server no longer has as deleted", async () => {
        const { api, session } = setup()
        session.change(() => ({ text: "hello" }))
        await vi.advanceTimersByTimeAsync(1000)
        api.remove.mockRejectedValueOnce(Object.assign(new Error("Note not found."), { status: 404 }))
        await expect(session.remove()).resolves.toBeUndefined()
    })

    it("keeps a sent quote sent on the next save", async () => {
        const { api, session } = setup()
        session.change(() => ({ text: "quote\nJane Sample" }))
        await expect(session.save()).resolves.toBe(1)
        session.quoteSaved({ id: 3, noteId: 1, version: 1, side: "buying", total: 1, createdAt: "", sentAt: "2026-12-22T10:00:00.000Z", lines: [] })
        session.change((d) => ({ text: `${d.text}\n2 maples` }))
        await vi.advanceTimersByTimeAsync(1000)

        expect(api.update.mock.calls.at(-1)![1].status).toBe("sent")
        expect(session.getState().saved?.quotes.map((q) => q.id)).toEqual([3])
    })

    it("deletes a note that was saved", async () => {
        const { api, session } = setup()
        session.change(() => ({ text: "hello" }))
        await vi.advanceTimersByTimeAsync(1000)
        await session.remove()
        expect(api.remove).toHaveBeenCalledWith(1)
    })

    it("saves before handing over and writes nothing afterwards", async () => {
        const { api, session } = setup()
        const give = vi.fn(() => Promise.resolve())
        session.change(() => ({ text: "hello" }))
        await session.handOver(give)

        expect(api.create).toHaveBeenCalledTimes(1)
        expect(give).toHaveBeenCalledWith(1)
        session.change(() => ({ text: "typed late" }))
        await vi.advanceTimersByTimeAsync(2000)
        expect(api.update).not.toHaveBeenCalled()
    })
})
