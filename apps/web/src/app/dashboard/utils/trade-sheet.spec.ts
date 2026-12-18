import { describe, expect, it } from "vitest"
import { buildTradeSheetRows, tradeSheetDate } from "./trade-sheet"

const line = (quantity: number, product: string) =>
    ({ productId: 1, product, sku: "", weight: 0, quantity, percent: 0, unitPrice: 0, lineTotal: 0 })

describe("buildTradeSheetRows", () => {
    const date = new Date(2026, 11, 18)

    it("writes one row per product, columns A to N", () => {
        const text = buildTradeSheetRows({ spot: 3404, lines: [line(3, "1oz Bar"), line(2, "20g Bar")] }, date)
        const rows = text.split("\n").map((r) => r.split("\t"))
        expect(rows).toHaveLength(2)
        expect(rows[0]).toEqual(["AM", "DU", "", "3", "1oz Bar", "18/12/2026", "3404", "Quote Only", "", "", "", "", "", "Quote Only"])
        expect(rows[1][3]).toBe("2")
        expect(rows[1][4]).toBe("20g Bar")
        expect(rows[0]).toHaveLength(14)
    })

    it("keeps a spot to two decimals with no separators", () => {
        const text = buildTradeSheetRows({ spot: 1234.5678, lines: [line(1, "Coin")] }, date)
        expect(text.split("\t")[6]).toBe("1234.57")
    })

    it("pads the date", () => {
        expect(tradeSheetDate(new Date(2026, 0, 5))).toBe("05/01/2026")
    })
})
