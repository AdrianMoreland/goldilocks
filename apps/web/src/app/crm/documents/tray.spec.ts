import { describe, expect, it } from "vitest"
import { addToTray, blockReason, collect, refsToItems, type TrayItem } from "./tray"

const pdf = (over: Partial<TrayItem> = {}): TrayItem => ({
    ref: "INV-1",
    file: {} as File,
    kind: "INVOICE",
    customerName: "Example Customer",
    lineCount: 1,
    correctable: true,
    ticked: true,
    ...over,
})

describe("blockReason", () => {
    it("asks for a ticked document", () => {
        expect(blockReason("statement", [pdf({ ticked: false })])).toMatch(/at least one/)
    })
    it("allows one customer across several documents, ignoring case and unticked ones", () => {
        const items = [pdf(), pdf({ ref: "SOR-2", customerName: "example customer " }), pdf({ ref: "X", customerName: "Other", ticked: false })]
        expect(blockReason("statement", items)).toBeNull()
        expect(blockReason("recap", items)).toBeNull()
    })
    it("refuses two different names", () => {
        expect(blockReason("recap", [pdf(), pdf({ ref: "INV-2", customerName: "Other" })])).toMatch(/different names/)
    })
    it("keeps purchase documents out of the recap but not the statement", () => {
        const items = [pdf({ ref: "POR-1", kind: "PURCHASE_ORDER" })]
        expect(blockReason("recap", items)).toMatch(/POR-1/)
        expect(blockReason("statement", items)).toBeNull()
    })
    it("corrects exactly one PDF the wording tool accepts", () => {
        expect(blockReason("correct", [pdf()])).toBeNull()
        expect(blockReason("correct", [pdf(), pdf({ ref: "INV-2" })])).toMatch(/exactly one/)
        expect(blockReason("correct", [pdf({ correctable: false })])).toMatch(/cannot be corrected/)
        expect(blockReason("correct", refsToItems("INV-9"))).toMatch(/PDF/)
    })
})

describe("tray items", () => {
    it("splits typed numbers and lets a later add replace the same number", () => {
        const typed = refsToItems(" INV-1, INV-2\nINV-1 ")
        expect(typed.map((i) => i.ref)).toEqual(["INV-1", "INV-2"])
        const next = addToTray(typed, [pdf()])
        expect(next.map((i) => [i.ref, i.file !== undefined])).toEqual([
            ["INV-1", true],
            ["INV-2", false],
        ])
    })
})

describe("collect", () => {
    it("keeps what it could read and names what it could not", async () => {
        const out = await collect<string>(
            [
                { label: "a.pdf", read: async () => "a" },
                { label: "b.pdf", read: async () => Promise.reject(new Error("Not a PDF.")) },
                { label: "c.pdf", read: async () => "c" },
            ],
            (current, next) => ({ found: (current ?? "") + next, refused: null }),
        )
        expect(out).toEqual({ found: "ac", problems: ["b.pdf: Not a PDF."] })
    })
})
