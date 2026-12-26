import { describe, expect, it } from "vitest"
import type { TradeCartResponse } from "@goldilocks/shared-types"
import { addToList, emptyLine, lineToAddTo, takeOneFromList, listTotal, mergeCarts, originRow, syncTicked, withEmptyLine, withMetalName, type TradeLine } from "./trade-list"

const line = (id: number, metal: TradeLine["metal"], productId: number | null, baseId?: number | null): TradeLine =>
    ({ id, metal, productId, baseId, quantity: 1, percent: 5 })
let next = 100
const newId = () => next++

describe("withEmptyLine", () => {
    it("keeps every filled line and adds one unfilled line for the metal switched to", () => {
        const lines = withEmptyLine([line(1, "GOLD", 10)], "SILVER", newId)
        expect(lines.map((l) => [l.metal, l.productId])).toEqual([["GOLD", 10], ["SILVER", null]])
    })

    it("never stacks unfilled lines", () => {
        const silver = withEmptyLine([line(1, "GOLD", 10)], "SILVER", newId)
        const platinum = withEmptyLine(silver, "PLATINUM", newId)
        expect(platinum.map((l) => [l.metal, l.productId])).toEqual([["GOLD", 10], ["PLATINUM", null]])
        expect(withEmptyLine(platinum, "PLATINUM", newId)).toEqual(platinum)
    })
})

describe("syncTicked", () => {
    const make = (productId: number) => line(newId(), "GOLD", productId)

    it("changes only the ticked metal's lines", () => {
        const before = [line(1, "SILVER", 20), line(2, "GOLD", 10)]
        const after = syncTicked(before, "GOLD", [11], make)
        expect(after.map((l) => [l.metal, l.productId])).toEqual([["SILVER", 20], ["GOLD", 11]])
    })

    it("keeps a line whose variant was switched", () => {
        const switched = line(1, "GOLD", 12, 10)
        expect(syncTicked([switched], "GOLD", [10], make)).toEqual([switched])
    })

    it("adds the row's own product back when a switched line's row is unticked and ticked again", () => {
        const unticked = syncTicked([line(1, "GOLD", 12, 10)], "GOLD", [], make)
        expect(unticked.map((l) => l.productId)).toEqual([12])
        expect(syncTicked(unticked, "GOLD", [10], make).map((l) => l.productId)).toEqual([10])
    })

    it("leaves the list untouched when nothing is ticked and no line is tied to a row", () => {
        const before = [line(1, "GOLD", 10), line(2, "SILVER", 22, 20)]
        expect(syncTicked(before, "GOLD", [], make)).toBe(before)
    })
})

describe("originRow", () => {
    it("remembers a ticked row, and nothing for an unticked one", () => {
        expect(originRow(line(1, "GOLD", 10), [10])).toBe(10)
        expect(originRow(line(1, "GOLD", 11, 10), [10])).toBe(10)
        expect(originRow(line(1, "GOLD", 10), [])).toBeNull()
    })
})

const cart = (metalType: "GOLD" | "SILVER", spot: number, names: string[], totalPrice: number) =>
    ({
        metalType, spot, transactionType: "buying", totalWeight: names.length * 31, totalPrice, averagePerGram: 1,
        lines: names.map((product, i) => ({ productId: i, product, sku: product, weight: 31, quantity: 1, percent: 5, unitPrice: 1, lineTotal: 1 })),
    }) as TradeCartResponse

describe("listTotal", () => {
    const lines = [line(1, "GOLD", 10), line(2, "SILVER", 20)]
    const gold = cart("GOLD", 3000, ["1oz Bar"], 3150)
    const silver = cart("SILVER", 30, ["1kg Silver Bar"], 1000)

    it("is the total once every metal in the list is priced", () => {
        expect(listTotal(lines, mergeCarts(lines, { GOLD: gold, SILVER: silver }))).toBe(4150)
    })

    it("is not given while a metal in the list has no price", () => {
        expect(listTotal(lines, mergeCarts(lines, { GOLD: gold }))).toBeUndefined()
        expect(listTotal(lines, undefined)).toBeUndefined()
    })

    it("does not wait for a metal that only has an unfilled line", () => {
        const waiting = [line(1, "GOLD", 10), line(2, "SILVER", null)]
        expect(listTotal(waiting, mergeCarts(waiting, { GOLD: gold }))).toBe(3150)
    })
})

describe("mergeCarts", () => {
    const lines = [line(1, "SILVER", 20), line(2, "GOLD", 10), line(3, "SILVER", 21), line(4, "GOLD", null)]

    it("puts the lines back in list order, names the metal and adds the totals", () => {
        const merged = mergeCarts(lines, { GOLD: cart("GOLD", 3000, ["1oz Bar"], 3150.1), SILVER: cart("SILVER", 30, ["1oz Britannia", "1kg Silver Bar"], 1000.2) })!
        expect(merged.lines.map((l) => l.product)).toEqual(["1oz Silver Britannia", "1oz Gold Bar", "1kg Silver Bar"])
        expect(merged.totalPrice).toBe(4150.3)
        expect(merged.spots).toEqual([{ metalType: "GOLD", spot: 3000 }, { metalType: "SILVER", spot: 30 }])
    })

    it("leaves a one-metal list exactly as the API priced it", () => {
        const gold = cart("GOLD", 3000, ["1oz Bar"], 3150)
        expect(mergeCarts([line(2, "GOLD", 10)], { GOLD: gold })).toEqual({ ...gold, spots: [{ metalType: "GOLD", spot: 3000 }] })
    })

    it("has no result for an empty list", () => {
        expect(mergeCarts([line(4, "GOLD", null)], {})).toBeUndefined()
    })

    it.each([
        ["1kg Coin", "1kg Silver Coin"],
        ["1/10oz US Eagle", "1/10oz Silver US Eagle"],
        ["Full Sovereign", "Silver Full Sovereign"],
    ])("adds the metal to %s", (name, shown) => {
        expect(withMetalName(name, "SILVER")).toBe(shown)
    })

    it("does not repeat a metal word already in the name", () => {
        expect(withMetalName("1oz Gold Krugerrand", "GOLD")).toBe("1oz Gold Krugerrand")
    })
})

describe("addToList and takeOneFromList", () => {
    it("adds a line, then one more of it, and undoes one at a time", () => {
        const once = addToList([], line(1, "GOLD", 10))
        const twice = addToList(once, line(2, "GOLD", 10))
        expect(twice).toEqual([{ ...line(1, "GOLD", 10), quantity: 2 }])
        expect(lineToAddTo(once, line(2, "GOLD", 10))).toBe(1)
        expect(takeOneFromList(twice, 1)).toEqual(once)
        expect(takeOneFromList(once, 1)).toEqual([])
        expect(takeOneFromList(once, 99)).toBe(once)
    })

    it("fills its metal's unfilled line and leaves the other metal's alone", () => {
        const before = [emptyLine("SILVER", 1), emptyLine("GOLD", 2)]
        expect(lineToAddTo(before, line(3, "GOLD", 10))).toBe(2)
        expect(addToList(before, line(3, "GOLD", 10))).toEqual([emptyLine("SILVER", 1), { ...line(3, "GOLD", 10), id: 2 }])
    })

    it("undoes on the line the press changed, even once its product is switched", () => {
        // Line 1 was added as product 10 and switched to 11; line 2 now holds 10.
        const lines = [line(1, "GOLD", 11), line(2, "GOLD", 10)]
        expect(takeOneFromList(lines, 1)).toEqual([line(2, "GOLD", 10)])
    })
})
