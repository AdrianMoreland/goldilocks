import { NotebookNoteCreateSchema, parseNote } from "@goldilocks/shared-types"
import { describe, expect, it } from "vitest"
import { catalogueFrom } from "../../notebook/note-model"
import { followUpNote } from "./follow-up-note"

const line = (product: string, quantity: number, lineTotal: number) => ({
    productId: 1, product, sku: "S", weight: 31.1, quantity, percent: 5.5, unitPrice: lineTotal / quantity, lineTotal,
})
const cart = {
    metalType: "GOLD" as const,
    transactionType: "buying" as const,
    spot: 3600,
    lines: [line("1oz Gold Bar", 1, 3800.5), line("100g Gold Bar", 2, 24500)],
    totalWeight: 231,
    averagePerGram: 100,
    totalPrice: 28300.5,
}
const NOW = new Date(2026, 2, 2, 14, 30)

describe("followUpNote", () => {
    const note = followUpNote(cart, "buying", "whatsapp", NOW)

    it("is one to-do carrying the quote, due in two days at ten", () => {
        expect(NotebookNoteCreateSchema.parse(note)).toBeTruthy()
        expect(note.tasks).toHaveLength(1)
        expect(note.tasks![0]!.text).toContain("1 x 1oz Gold Bar")
        expect(note.tasks![0]!.text).toContain("2 x 100g Gold Bar")
        expect(note.tasks![0]!.dueAt).toBe(new Date(2026, 2, 4, 10).toISOString())
    })

    it("reads back in the notebook as the same to-do, so opening it changes nothing", () => {
        const parsed = parseNote(note.text!, { catalogue: catalogueFrom([]), now: NOW })
        expect(parsed.warnings).toEqual([])
        expect(parsed.todos.map((t) => [t.text, t.due])).toEqual([[note.tasks![0]!.text, null]])
    })
})
