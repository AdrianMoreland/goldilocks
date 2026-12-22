import { describe, expect, it } from "vitest"
import type { RecapLookupResponse } from "@goldilocks/shared-types"
import { buildRecapReady, recapDrafts, leftOut, recapIssues, setLot, setName, setRefinery, setSerial, toggleLot } from "./recap-form"

const found = (): RecapLookupResponse => ({
    customerId: 5,
    customerName: "Example Customer Ltd",
    currency: "GBP",
    lots: [
        { key: "a", invoiceRef: "INV-TEST-1", name: "Silver Bar 100oz", metal: "SILVER", qty: 1, fineOz: "100", cost: "3900", included: true, serials: ["A1", "A2"], refinery: "" },
        { key: "b", invoiceRef: "INV-TEST-2", name: "Gold Bar", metal: "GOLD", qty: 1, fineOz: null, cost: "2000", included: false, serials: [], refinery: "" },
    ],
})

describe("toggleLot / setLot", () => {
    it("flips one lot without touching the others or the original", () => {
        const f = found()
        const next = toggleLot(f.lots, "a")
        expect(next[0].included).toBe(false)
        expect(next[1]).toBe(f.lots[1])
        expect(f.lots[0].included).toBe(true)
    })

    it("fills a missing value and includes the lot once it is complete", () => {
        const next = setLot(found().lots, "b", { fineOz: "1.5" })
        expect(next[1]).toMatchObject({ fineOz: "1.5", included: true })
    })
})

describe("recapIssues", () => {
    it("is empty when approved lots are complete and the spot is readable", () => {
        expect(recapIssues(found().lots, "39,47")).toEqual([])
    })

    it("asks for a spot price", () => {
        expect(recapIssues(found().lots, "")).toEqual(["Enter today's spot price."])
        expect(recapIssues(found().lots, "abc")).toEqual(["Enter today's spot price."])
    })

    it("needs at least one approved lot", () => {
        expect(recapIssues(toggleLot(found().lots, "a"), "39.47")).toEqual(["Approve at least one purchase."])
    })

    it("names an approved lot with a missing or unreadable value", () => {
        const lots = toggleLot(found().lots, "b")
        expect(recapIssues(lots, "39.47")).toEqual(["Gold Bar: enter the fine ounces."])
        expect(recapIssues(setLot(lots, "b", { fineOz: "x" }), "39.47")).toEqual(["Gold Bar: enter the fine ounces."])
    })

    it("limits a recap to 200 bars or items", () => {
        const lots = [{ ...found().lots[0], qty: 201, serials: [], refinery: "" }]
        expect(recapIssues(lots, "39.47")).toContain("A recap holds up to 200 bars or items: untick some.")
    })
})

describe("buildRecapReady", () => {
    it("builds what the server expects from the approved lots only", () => {
        const f = found()
        const ready = buildRecapReady(f, f.lots, "39,47", "2026-12-21")
        expect(ready).toEqual({
            kind: "RECAP",
            customerId: 5,
            invoiceRefs: ["INV-TEST-1"],
            currency: "GBP",
            spot: "39,47",
            date: "2026-12-21",
            lots: [{ invoiceRef: "INV-TEST-1", name: "Silver Bar 100oz", metal: "SILVER", fineOz: "100", cost: "3900", qty: 1, serials: ["A1", "A2"], refinery: "" }],
        })
    })

    it("returns null while something is missing", () => {
        const f = found()
        expect(buildRecapReady(f, f.lots, "", "2026-12-21")).toBeNull()
    })
})

describe("a document whose customer is not in Goldilocks", () => {
    const unlinked = { ...found(), customerId: null }

    it("needs a customer name", () => {
        expect(recapIssues(unlinked.lots, "39,47", "  ")).toEqual(["Enter the customer name."])
        expect(buildRecapReady(unlinked, unlinked.lots, "39,47", "2026-12-21", "")).toBeNull()
    })

    it("sends the typed name instead of an id, and the serial numbers with each lot", () => {
        const ready = buildRecapReady(unlinked, unlinked.lots, "39,47", "2026-12-21", " Typed Name Ltd ")
        expect(ready).toMatchObject({ customerId: null, customerName: "Typed Name Ltd" })
        expect(ready?.lots[0].serials).toEqual(["A1", "A2"])
    })

    it("sends no name for a linked customer", () => {
        const ready = buildRecapReady(found(), found().lots, "39,47", "2026-12-21", "ignored")
        expect(ready?.customerId).toBe(5)
        expect(ready).not.toHaveProperty("customerName")
    })
})

describe("recapDrafts: one recap per metal", () => {
    const mixed = () => setLot(found().lots, "b", { fineOz: "1.5" })

    it("makes one draft per approved metal, each with its own spot and invoices", () => {
        const out = recapDrafts(found(), mixed(), { GOLD: "3600", SILVER: "39,47" }, "2026-12-21")
        expect(out.issues).toEqual([])
        expect(out.drafts?.map((d) => [d.spot, d.invoiceRefs, d.lots.map((l) => l.metal)])).toEqual([
            ["3600", ["INV-TEST-2"], ["GOLD"]],
            ["39,47", ["INV-TEST-1"], ["SILVER"]],
        ])
    })

    it("asks for the spot of each metal that is missing one, and makes nothing", () => {
        const out = recapDrafts(found(), mixed(), { SILVER: "39,47" }, "2026-12-21")
        expect(out.issues).toEqual(["Enter today's gold spot price."])
        expect(out.drafts).toBeNull()
    })

    it("keeps the plain wording for a single metal", () => {
        expect(recapDrafts(found(), found().lots, {}, "2026-12-21").issues).toEqual(["Enter today's spot price."])
        expect(recapDrafts(found(), found().lots, { SILVER: "39" }, "2026-12-21").drafts).toHaveLength(1)
    })

    it("asks once for what both drafts share", () => {
        const unlinked = { ...found(), customerId: null }
        expect(recapDrafts(unlinked, mixed(), { GOLD: "1", SILVER: "1" }, "2026-12-21", "").issues).toEqual(["Enter the customer name."])
        expect(recapDrafts(found(), toggleLot(found().lots, "a"), {}, "2026-12-21").issues).toEqual(["Approve at least one purchase."])
    })
})

describe("editing serials and names", () => {
    const lots = () => [{ ...found().lots[0]!, qty: 2, serials: ["AB-1"], refinery: "" }]

    it("keeps one serial per bar, in order", () => {
        const [lot] = setSerial(lots(), lots()[0]!.key, 1, "AB-2")
        expect(lot!.serials).toEqual(["AB-1", "AB-2"])
    })

    it("changes the refiner apart from the serials", () => {
        const next = setRefinery(lots(), lots()[0]!.key, "JBR")
        expect(next[0]).toMatchObject({ refinery: "JBR", serials: ["AB-1"] })
    })

    it("names the invoices left out", () => {
        expect(leftOut(toggleLot(lots(), lots()[0]!.key))).toEqual([lots()[0]!.invoiceRef])
    })

    it("asks for a product name that was cleared", () => {
        const next = setName(lots(), lots()[0]!.key, " ")
        expect(recapIssues(next, "39.47")).toContain(`${next[0]!.invoiceRef}: enter the product name.`)
    })
})
