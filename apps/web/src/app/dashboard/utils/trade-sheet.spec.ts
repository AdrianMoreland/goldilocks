import { describe, expect, it } from "vitest"
import { buildTradeSheetRows, tradeSheetDate, tradeSheetProductName } from "./trade-sheet"

const line = (quantity: number, product: string) =>
    ({ productId: 1, product, sku: "", weight: 0, quantity, percent: 0, unitPrice: 0, lineTotal: 0 })

describe("buildTradeSheetRows", () => {
    const date = new Date(2026, 11, 18)

    it("writes one row per product, columns A to N", () => {
        const text = buildTradeSheetRows({ metalType: "GOLD", spot: 3404, lines: [line(3, "1oz Gold Bar"), line(2, "20g Gold Bar")] }, date)
        const rows = text.split("\n").map((r) => r.split("\t"))
        expect(rows).toHaveLength(2)
        expect(rows[0]).toEqual(["DU", "AM", "", "3", "1oz bar", "18/12/2026", "3404", "Quote Only", "", "", "", "", "", "Quote Only"])
        expect(rows[1][3]).toBe("2")
        expect(rows[1][4]).toBe("20g bar")
        expect(rows[0]).toHaveLength(14)
    })

    it("keeps a spot to two decimals with no separators", () => {
        const text = buildTradeSheetRows({ metalType: "GOLD", spot: 1234.5678, lines: [line(1, "Coin")] }, date)
        expect(text.split("\t")[6]).toBe("1234.57")
    })

    it("uses the gold sheet's drop-down names", () => {
        expect(tradeSheetProductName("1oz Maple Leaf", "GOLD")).toBe("1oz Maple")
        expect(tradeSheetProductName("50 g Gold PAMP Bar", "GOLD")).toBe("50g PAMP")
        expect(tradeSheetProductName("1kg Gold Bar", "GOLD")).toBe("1KG bar")
    })

    it("keeps a name with no drop-down match, and silver names", () => {
        expect(tradeSheetProductName("Double Sovereign", "GOLD")).toBe("Double Sovereign")
        expect(tradeSheetProductName("1oz Maple Leaf", "SILVER")).toBe("1oz Maple Leaf")
    })

    it("pads the date", () => {
        expect(tradeSheetDate(new Date(2026, 0, 5))).toBe("05/01/2026")
    })
})
