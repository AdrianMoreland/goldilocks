import { describe, expect, it } from "vitest"
import { buildCorrectionEdits, correctionIssues, type LineDraft } from "./correction-form"

const lines = [
    { productName: "Silver Bar 100g", serial: "AB1", comment: "" },
    { productName: "Gold Bar 50g", serial: "AB2", comment: "Serials: AB2" },
]

const same = (): LineDraft[] => lines.map((l) => ({ ...l }))

describe("buildCorrectionEdits", () => {
    it("makes no edits when nothing changed", () => {
        expect(buildCorrectionEdits(lines, same())).toEqual([])
    })

    it("replaces a product name and a serial", () => {
        const draft = same()
        draft[0] = { ...draft[0]!, productName: "Silver Bar 100g Heraeus", serial: "AB9" }
        expect(buildCorrectionEdits(lines, draft)).toEqual([
            { kind: "REPLACE_TEXT", role: "PRODUCT_NAME", lineIndex: 0, oldText: "Silver Bar 100g", newText: "Silver Bar 100g Heraeus" },
            { kind: "REPLACE_TEXT", role: "SERIAL", lineIndex: 0, oldText: "AB1", newText: "AB9" },
        ])
    })

    it("keeps several serial lines together in one edit", () => {
        const before = [{ productName: "Gold Bar", serial: "AB1\nAB2", comment: "" }]
        expect(buildCorrectionEdits(before, [{ ...before[0]!, serial: "AB1\nAB3" }])).toEqual([
            { kind: "REPLACE_TEXT", role: "SERIAL", lineIndex: 0, oldText: "AB1\nAB2", newText: "AB1\nAB3" },
        ])
    })

    it("adds a comment where there was none", () => {
        const draft = same()
        draft[0] = { ...draft[0]!, comment: "  Serials: AB1  " }
        expect(buildCorrectionEdits(lines, draft)).toEqual([{ kind: "ADD_LINE_COMMENT", lineIndex: 0, text: "Serials: AB1" }])
    })

    it("replaces an existing comment", () => {
        const draft = same()
        draft[1] = { ...draft[1]!, comment: "Serials: AB2, AB3" }
        expect(buildCorrectionEdits(lines, draft)).toEqual([
            { kind: "REPLACE_TEXT", role: "LINE_COMMENT", lineIndex: 1, oldText: "Serials: AB2", newText: "Serials: AB2, AB3" },
        ])
    })

    it("ignores whitespace-only differences", () => {
        const draft = same()
        draft[0] = { ...draft[0]!, productName: "  Silver Bar 100g " }
        expect(buildCorrectionEdits(lines, draft)).toEqual([])
    })
})

describe("correctionIssues", () => {
    const edit = { kind: "ADD_LINE_COMMENT" as const, lineIndex: 0, text: "x" }

    it("asks for a change and a reason", () => {
        expect(correctionIssues("", [])).toEqual(["Change at least one line.", "Say why the invoice is being corrected."])
    })

    it("wants a reason of some substance", () => {
        expect(correctionIssues("fix", [edit])).toEqual(["Say why the invoice is being corrected."])
    })

    it("is ready with a change and a reason", () => {
        expect(correctionIssues("Serial was missing on the original", [edit])).toEqual([])
    })

    it("stops at twenty edits", () => {
        const many = Array.from({ length: 21 }, () => edit)
        expect(correctionIssues("Serial was missing", many)).toEqual(["At most 20 changes at a time."])
    })
})
