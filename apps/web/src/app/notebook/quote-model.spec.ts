import { describe, expect, it } from "vitest"
import type { NotebookQuote, Product } from "@goldilocks/shared-types"
import { buildTradeSheetRows } from "../dashboard/utils/trade-sheet"
import { catalogueFrom, readNote } from "./note-model"
import { cartOf, cartsFrom, contactDetails, copyWarning, liveSpotBehind, quotedSpots, quoteMatches, spotKey, tradeListOf } from "./quote-model"

const product = (id: number, name: string, metalType: "GOLD" | "SILVER") =>
    ({ id, sku: `${metalType}-1OZ-BAR`, name, metalType, category: "BAR", weight: 31.1035, spreadSell: 0.035, spreadBuy: -0.02 }) as unknown as Product
const products = [product(5, "1oz Gold Bar", "GOLD"), product(9, "1oz Silver Bar", "SILVER")]
const read = (text: string) => readNote(text, {}, catalogueFrom(products), new Date(2026, 11, 22, 10, 0))

const noModes = () => 0

const quote: NotebookQuote = {
    id: 1,
    noteId: 2,
    version: 1,
    side: "buying",
    total: 6300,
    createdAt: "2026-12-22T10:00:00.000Z",
    sentAt: null,
    lines: [
        { productId: 5, product: "1oz Gold Bar", metalType: "GOLD", weight: 31.1035, quantity: 3, percent: 3.5, spot: 2000, unitPrice: 2070, lineTotal: 6210 },
        { productId: 9, product: "1oz Silver Bar", metalType: "SILVER", weight: 31.1035, quantity: 2, percent: 3.5, spot: 40, unitPrice: 45, lineTotal: 90 },
    ],
}

describe("cartsFrom", () => {
    it("makes one cart per metal with the usual percent and any typed spot", () => {
        const carts = cartsFrom(read("quote\n3x 1oz bar\n2x silver 1oz bar 5"), products, { [spotKey("GOLD")]: "2000" }, noModes)
        expect(carts).toEqual([
            { metalType: "GOLD", customSpot: 2000, items: [{ productId: 5, quantity: 3, percent: 3.5 }] },
            { metalType: "SILVER", items: [{ productId: 9, quantity: 2, percent: 5 }] },
        ])
    })

    it("uses the discount on a buyback", () => {
        expect(cartsFrom(read("buyback\n1oz bar"), products, {}, noModes)).toMatchObject([{ items: [{ percent: 2 }] }])
    })

    it("adds the market mode like the Trade tool, but leaves a typed percent alone", () => {
        const weekend = (metal: string, side: "buy" | "sell") => (metal === "GOLD" ? (side === "sell" ? 0.025 : -0.05) : 0)
        expect(cartsFrom(read("quote\n1oz bar\n2x silver 1oz bar 5"), products, {}, weekend)).toMatchObject([
            { items: [{ percent: 6 }] },
            { items: [{ percent: 5 }] },
        ])
        // Never below zero, as in the Trade tool.
        expect(cartsFrom(read("buyback\n1oz bar"), products, {}, weekend)).toMatchObject([{ items: [{ percent: 0 }] }])
    })

    it("says why it cannot price", () => {
        expect(cartsFrom(read("quote\nJane Sample"), products, {}, noModes)).toBe("No products in the note.")
    })
})

describe("old spot guard", () => {
    const at = (minutes: number) => new Date(Date.parse(quote.createdAt) + minutes * 60_000)
    const typed = { [spotKey("GOLD")]: "2000", [spotKey("SILVER")]: "40" }

    it("stops a quote that is as old as a red spot, typed spot or not", () => {
        expect(copyWarning(quote, "fresh", {}, at(24))).toBeNull()
        expect(copyWarning(quote, "fresh", typed, at(25))).toBe("This quote uses an old spot.")
    })

    it("stops a feed-priced quote while the feed is behind", () => {
        expect(copyWarning(quote, "late", {}, at(1))).toBe("The live spot may be out of date.")
        expect(copyWarning(quote, "stale", { [spotKey("GOLD")]: "2000" }, at(1))).not.toBeNull()
        expect(copyWarning(quote, "stale", typed, at(1))).toBeNull()
        expect(copyWarning(quote, "closed", {}, at(1))).toBeNull()
    })

    it("asks before pricing off a late feed", () => {
        expect(liveSpotBehind("late", [{ metalType: "GOLD", items: [] }])).toBe(true)
        expect(liveSpotBehind("late", [{ metalType: "GOLD", customSpot: 2000, items: [] }])).toBe(false)
        expect(liveSpotBehind("fresh", [{ metalType: "GOLD", items: [] }])).toBe(false)
    })
})

describe("quoteMatches", () => {
    const note = read("quote\n3x 1oz bar 3.5\n2x silver 1oz bar 3.5")
    const carts = cartsFrom(note, products, {}, noModes)
    it("holds until the side, a line or a typed spot changes", () => {
        if (typeof carts === "string") throw new Error(carts)
        expect(quoteMatches(quote, carts, "buying")).toBe(true)
        expect(quoteMatches(quote, carts, "selling")).toBe(false)
        expect(quoteMatches(quote, [carts[0]!], "buying")).toBe(false)
        expect(quoteMatches(quote, [{ ...carts[0]!, customSpot: 2100 }, carts[1]!], "buying")).toBe(false)
    })
})

describe("a cleared typed spot", () => {
    const carts = cartsFrom(read("quote\n3x 1oz bar 3.5\n2x silver 1oz bar 3.5"), products, {}, noModes)
    it("no longer counts the quote priced at it as current", () => {
        if (typeof carts === "string") throw new Error(carts)
        const marks = quotedSpots([{ ...carts[0]!, customSpot: 2000 }, carts[1]!])
        expect(quoteMatches(quote, carts, "buying", marks)).toBe(false)
        // The next quote, at the live spot, is current again.
        const live = { ...quote, lines: quote.lines.map((l) => (l.metalType === "GOLD" ? { ...l, spot: 2011 } : l)) }
        expect(quoteMatches(live, carts, "buying", marks)).toBe(true)
        expect(quoteMatches(quote, carts, "buying", quotedSpots(carts))).toBe(true)
    })
})

describe("a saved quote", () => {
    it("gives trade sheet rows for one metal, with the customer and no premium", () => {
        const rows = buildTradeSheetRows(cartOf(quote, "GOLD"), new Date(2026, 11, 22), { customer: "Jane Sample", initials: "XY", branch: "ZZ" })
        expect(rows.split("\t").slice(0, 7)).toEqual(["ZZ", "XY", "Jane Sample", "3", "1oz bar", "22/12/2026", "2000"])
        expect(rows).not.toContain("3.5")
        expect(rows).not.toContain("\n")
    })

    it("goes back to the Trade tool one metal at a time", () => {
        expect(tradeListOf(quote, "SILVER")).toEqual({
            metal: "SILVER",
            side: "buying",
            spot: 40,
            items: [{ productId: 9, productName: "1oz Silver Bar", quantity: 2, percent: 3.5 }],
        })
    })

    it("lists contact details in Business Central order", () => {
        expect(contactDetails(read("quote\nJane Sample\njane@example.com\n087 000 0000\n3x 1oz bar"))).toBe(
            "Jane Sample\n087 000 0000\njane@example.com\n3 x 1oz Gold Bar",
        )
    })
})
