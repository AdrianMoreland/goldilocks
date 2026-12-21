import { describe, expect, it } from "vitest"
import type { CertificateDraft } from "@goldilocks/shared-types"
import { parseNumber, setProduct, readinessIssues } from "./certificate-form"

const draft = (): CertificateDraft => ({
    kind: "CERTIFICATE",
    customerId: 1,
    invoiceRefs: ["INV-TEST-1"],
    verificationDate: "2026-12-20",
    representative: "",
    products: [
        { name: "Gold Coin", family: "GOLD_COIN", quantity: 2, unit: "oz", unitWeight: 1, purityPermille: null, mint: "" },
    ],
})

describe("parseNumber", () => {
    it.each([
        ["999.9", 999.9],
        ["999,9", 999.9],
        [" 100 ", 100],
        ["", null],
        ["abc", null],
        ["-3", null],
        ["0", null],
    ])("reads %j", (text, expected) => {
        expect(parseNumber(text)).toBe(expected)
    })
})

describe("setProduct", () => {
    it("changes one product without touching the others or the original", () => {
        const d = draft()
        d.products.push({ ...d.products[0], name: "Other" })
        const next = setProduct(d, 1, { purityPermille: 999 })
        expect(next.products[1].purityPermille).toBe(999)
        expect(next.products[0].purityPermille).toBeNull()
        expect(d.products[1].purityPermille).toBeNull()
    })
})

describe("readinessIssues", () => {
    it("lists what is missing in plain words", () => {
        expect(readinessIssues(draft())).toEqual([
            "Enter the authorised representative's name.",
            "Gold Coin: enter the purity.",
            "Gold Coin: enter the mint or refiner.",
        ])
    })

    it("asks for a weight when it could not be read", () => {
        const d = setProduct(draft(), 0, { unitWeight: null, purityPermille: 999.9, mint: "Austrian Mint" })
        expect(readinessIssues({ ...d, representative: "Pat Example" })).toEqual(["Gold Coin: enter the weight of one piece."])
    })

    it("is empty when the statement is ready", () => {
        const d = setProduct(draft(), 0, { purityPermille: 999.9, mint: "Austrian Mint" })
        expect(readinessIssues({ ...d, representative: "Pat Example" })).toEqual([])
    })

    it("asks for a customer name only when the customer is not in Goldilocks", () => {
        const d = { ...setProduct(draft(), 0, { purityPermille: 999.9, mint: "Austrian Mint" }), representative: "Pat Example" }
        const unlinked = { ...d, customerId: null }
        expect(readinessIssues(unlinked)).toEqual(["Enter the customer's name."])
        expect(readinessIssues({ ...unlinked, customerName: "Typed Name" })).toEqual([])
    })

    it("rejects a purity above 1000 and a bad date", () => {
        const d = setProduct(draft(), 0, { purityPermille: 1200, mint: "Austrian Mint" })
        const issues = readinessIssues({ ...d, representative: "Pat Example", verificationDate: "" })
        expect(issues).toContain("Enter the verification date.")
        expect(issues).toContain("Gold Coin: purity is parts per thousand, so it cannot be more than 1000.")
    })
})
