import { describe, expect, it } from "vitest"
import { appendTradeList } from "./import-list"
import { readNote } from "./note-model"

const catalogue = { pricing: [{ id: 5, sku: "GOLD-1OZ-BAR", name: "1oz Gold Bar", metal: "GOLD" as const, category: "BAR" as const }] }
const at = new Date(2026, 11, 22, 10, 0)
const draft = { text: "Jane Sample", corrections: {}, ticks: {}, status: null, tasks: [] }
const list = { metal: "GOLD" as const, side: "buying" as const, spot: 2000, items: [{ productId: 5, productName: "1oz Gold Bar", quantity: 3, percent: 3.5 }] }

describe("appendTradeList", () => {
    it("switches the note's card/cash fee on when the Trade tool had it on, and otherwise leaves it", () => {
        expect(appendTradeList(draft, { ...list, cardFee: true }, catalogue, at).corrections?.["card-fee"]).toBe("on")
        expect(appendTradeList({ ...draft, corrections: { "card-fee": "on" } }, list, catalogue, at).corrections?.["card-fee"]).toBe("on")
    })

    it("adds a line under the typed text and pins what was sent", () => {
        const next = appendTradeList(draft, list, catalogue, at)
        expect(next.text).toBe("Jane Sample\n3x 1oz Gold Bar 3.5%")

        const note = readNote(next.text!, next.corrections!, catalogue, at)
        expect(next.corrections!["spot:GOLD"]).toBe("2000")
        expect(note.type).toBe("quote")
        expect(note.products).toMatchObject([{ productId: 5, quantity: 3, percent: 3.5, metal: "GOLD" }])
    })
})
