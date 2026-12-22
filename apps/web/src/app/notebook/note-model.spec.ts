import { describe, expect, it } from "vitest"
import type { MatchCatalogue } from "@goldilocks/shared-types"
import { correctItem, dueToIso, isCompleteDay, isoToDue, mergeTasks, pickStatus, readNote, statusFor, storedKey, toTaskInputs } from "./note-model"

const catalogue: MatchCatalogue = { pricing: [{ id: 1, sku: "AU-1OZ-BAR", name: "1oz Gold Bar", metal: "GOLD", category: "BAR" }] }
const now = new Date(2026, 11, 22, 10, 0)

describe("stored corrections", () => {
    it("keeps a person's correction while the text grows", () => {
        const first = readNote("quote\nJoe Bloggs\n3x 1oz bar", {}, catalogue, now)
        const fixed = correctItem({ name: "Jo Bloggs" }, first.products[0]!.key, { percent: 3.5 })
        const later = readNote("quote\nJoe Bloggs\n3x 1oz bar\ncheck safe", fixed, catalogue, now)
        expect(later.name).toBe("Jo Bloggs")
        expect(later.products[0]!.percent).toBe(3.5)
    })

    it("merges two changes to one item", () => {
        const c = correctItem(correctItem({}, "p:x#1", { percent: 2 }), "p:x#1", { quantity: 4 })
        expect(JSON.parse(c["p:x#1"]!)).toEqual({ percent: 2, quantity: 4 })
    })

    it("fits a long item key into the API's limit", () => {
        const long = `t:${"ring the bank about the transfer ".repeat(5)}#1`
        expect(storedKey(long).length).toBeLessThanOrEqual(64)
        expect(storedKey(long)).not.toBe(storedKey(long.replace("#1", "#2")))
    })
})

describe("to-dos", () => {
    const saved = [{ id: 7, text: "check safe", dueAt: null, done: true }]

    it("keeps the id and tick of a saved to-do, and of a reworded one", () => {
        const read = readNote("task\ncheck safe", {}, catalogue, now)
        expect(mergeTasks(read.todos, saved, {})[0]).toMatchObject({ id: 7, done: true })
        const reworded = readNote("task\ncheck the safe", {}, catalogue, now)
        expect(toTaskInputs(mergeTasks(reworded.todos, saved, {}))[0]).toMatchObject({ id: 7, text: "check the safe" })
    })

    it("does not move a tick onto other text written over the line", () => {
        const over = readNote("task\nring the bank", {}, catalogue, now)
        expect(mergeTasks(over.todos, saved, {})[0]).toMatchObject({ id: 7, done: false })
        const started = readNote("task\nc", {}, catalogue, now)
        expect(mergeTasks(started.todos, saved, {})[0]!.done).toBe(false)
        const reworded = readNote("task\ncheck the safe", {}, catalogue, now)
        expect(mergeTasks(reworded.todos, saved, {})[0]!.done).toBe(true)
    })

    it("takes no day while its year is still being typed", () => {
        for (const day of ["0002-12-22", "0020-12-22", "0202-12-22"]) expect(isCompleteDay(day)).toBe(false)
        expect(isCompleteDay("2026-12-22")).toBe(true)
    })

    it("round-trips a day with and without a time", () => {
        for (const due of [{ date: "2026-12-23", time: "15:00" }, { date: "2026-12-23", time: null }]) {
            expect(isoToDue(dueToIso(due))).toEqual(due)
        }
    })
})

describe("status", () => {
    it("follows the missing details until a person moves the quote on", () => {
        expect(statusFor("quote", "ready", 2)).toBe("missing")
        expect(statusFor("quote", "missing", 0)).toBe("ready")
        expect(statusFor("quote", "sent", 2)).toBe("sent")
        expect(statusFor("task", "sent", 0)).toBe("open")
    })
})

describe("a status set by hand", () => {
    it("survives later typing that would read as another type", () => {
        const { status, corrections } = pickStatus({}, "quote", "won")
        const later = readNote("call\nJane Sample", corrections, catalogue, now)
        expect(later.type).toBe("quote")
        expect(statusFor(later.type!, status, later.missing.length)).toBe("won")
    })
})

describe("a cleared time", () => {
    const todo = { key: "d:ring", lineIndex: 0, text: "ring back", due: null }
    const saved = [{ id: 1, text: "ring back", dueAt: "2026-12-23T10:00:00.000Z", done: false }]

    it("keeps a time set elsewhere", () => {
        expect(mergeTasks([todo], saved, {})[0]!.dueAt).toBe(saved[0]!.dueAt)
    })

    it("stays cleared once a person removed it", () => {
        const corrections = correctItem({}, todo.key, { due: null })
        expect(mergeTasks([todo], saved, {}, corrections)[0]!.dueAt).toBeNull()
    })
})
