import { describe, expect, it } from "vitest"
import type { CertificateLookupResponse, RecapImportResponse } from "@goldilocks/shared-types"
import { mergeCertificate, mergeRecap } from "./merge-imports"

const recap = (ref: string, over: Partial<RecapImportResponse> = {}): RecapImportResponse => ({
    customerId: 5,
    customerName: "Imaginary Customer",
    currency: "EUR",
    lots: [{ key: `${ref}#1`, invoiceRef: ref, name: "1oz Gold Bar", metal: "GOLD", qty: 1, fineOz: "0.9999", cost: "2000", included: true, serials: [], refinery: "" }],
    source: "IMPORT",
    documentKind: "INVOICE",
    documentNo: ref,
    customerLinked: true,
    notes: [`check ${ref}`],
    ...over,
})

const certificate = (ref: string, customerName = "Imaginary Customer"): CertificateLookupResponse => ({
    customerName,
    source: "BC",
    draft: {
        kind: "CERTIFICATE",
        customerId: null,
        customerName,
        invoiceRefs: [ref],
        verificationDate: "2026-12-21",
        representative: "",
        products: [{ name: "1oz Gold Bar", family: "GOLD_BAR", quantity: 1, unit: "oz", unitWeight: 1, purityPermille: 999.9, mint: "PAMP" }],
    },
})

describe("mergeRecap", () => {
    it("takes the first document as it is, then adds the next one's lines", () => {
        const first = mergeRecap(null, recap("PSIN-1")).found
        const { found, refused } = mergeRecap(first, recap("SOR-2"))
        expect(refused).toBeNull()
        expect(found.lots.map((l) => l.invoiceRef)).toEqual(["PSIN-1", "SOR-2"])
        expect("notes" in found && found.notes).toEqual(["check PSIN-1", "check SOR-2"])
    })

    it("does not add the same document twice and keeps what was edited", () => {
        const edited = recap("PSIN-1")
        edited.lots[0].cost = "1999"
        const { found, refused } = mergeRecap(edited, recap("PSIN-1"))
        expect(refused).toBe("PSIN-1 is already added.")
        expect(found).toBe(edited)
    })

    it("refuses another customer's document", () => {
        const current = recap("PSIN-1")
        const { found, refused } = mergeRecap(current, recap("PSIN-2", { customerId: null, customerName: "Someone Else" }))
        expect(refused).toBe("PSIN-2 is for Someone Else, not Imaginary Customer.")
        expect(found).toBe(current)
    })
})

describe("mergeCertificate", () => {
    it("adds products and invoice numbers", () => {
        const { found, refused } = mergeCertificate(certificate("PSIN-1"), certificate("PSIN-2"))
        expect(refused).toBeNull()
        expect(found.draft.invoiceRefs).toEqual(["PSIN-1", "PSIN-2"])
        expect(found.draft.products).toHaveLength(2)
    })

    it("refuses a repeat and another customer", () => {
        expect(mergeCertificate(certificate("PSIN-1"), certificate("PSIN-1")).refused).toBe("PSIN-1 is already added.")
        expect(mergeCertificate(certificate("PSIN-1"), certificate("PSIN-2", "Someone Else")).refused).toBe("PSIN-2 is for Someone Else, not Imaginary Customer.")
    })
})
