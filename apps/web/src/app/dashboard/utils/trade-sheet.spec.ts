import { describe, expect, it } from "vitest"
import { buildTradeSheetPurchaseRows, buildTradeSheetRows, tradeSheetDate, tradeSheetProductName } from "./trade-sheet"

const line = (quantity: number, product: string, unitPrice = 0) =>
    ({ productId: 1, product, sku: "", weight: 0, quantity, percent: 0, unitPrice, lineTotal: unitPrice * quantity })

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

describe("buildTradeSheetPurchaseRows", () => {
    it("writes columns A to I, with the price paid formula and the price per item", () => {
        const text = buildTradeSheetPurchaseRows({ metalType: "GOLD", spot: 3404.126, lines: [line(3, "1oz Gold Bar", 3250.456), line(2, "Double Sovereign", 900)] })
        const rows = text.split("\n").map((r) => r.split("\t"))
        expect(rows).toHaveLength(2)
        expect(rows[0]).toEqual(["DU", "AM", "", "3", "1oz bar", "3404.13", "", "=INDEX(D:D,ROW())*INDEX(I:I,ROW())", "3250.46"])
        expect(rows[1][4]).toBe("Double Sovereign")
        expect(rows[1][8]).toBe("900")
    })

    it("has no quote markers and stops before the sheet's other formula columns", () => {
        const text = buildTradeSheetPurchaseRows({ metalType: "SILVER", spot: 30, lines: [line(1, "1oz Maple Leaf", 31)] })
        expect(text).not.toMatch(/Quote/i)
        expect(text.split("\t")).toHaveLength(9)
    })
})
