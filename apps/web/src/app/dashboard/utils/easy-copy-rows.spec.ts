import { describe, expect, it } from "vitest"
import type { Product } from "@goldilocks/shared-types"
import { buildClipboardPayload, toExportableColumnIds } from "../components/table/clipboard-table"
import { buildDisplayProducts } from "../components/table/product-grouping"
import { easyCopyRows, rowToUntick } from "./easy-copy-rows"

const product = (id: number, name: string, weight: number, priceSell: number, spreadSell: number) =>
    ({
        id, name, weight, priceSell, spreadSell, sku: `SKU-${id}`, metalType: "GOLD", category: "BAR",
        marketValue: 3000, priceBuy: 2900, spreadBuy: 0.03, priceSellVatExcl: priceSell,
    }) as unknown as Product

const REGULAR = 1
const PAMP = 2
const BAR_100G = 3
const atCard = buildDisplayProducts([
    product(REGULAR, "1 oz Gold Bar", 31.1035, 3180, 0.06),
    product(PAMP, "1 oz PAMP Gold Bar", 31.1035, 3270, 0.09),
    product(BAR_100G, "100 g Gold Bar", 100, 9900, 0.03),
])
const atTypedSpot = buildDisplayProducts([
    product(REGULAR, "1 oz Gold Bar", 31.1035, 4240, 0.06),
    product(PAMP, "1 oz PAMP Gold Bar", 31.1035, 4360, 0.09),
    product(BAR_100G, "100 g Gold Bar", 100, 13200, 0.03),
])
const row = (id: number) => atCard.find((p) => p.id === id)!
const copy = (rows: ReturnType<typeof easyCopyRows>) =>
    buildClipboardPayload(rows, toExportableColumnIds(["name", "priceSell", "spreadSell"]))

describe("easyCopyRows", () => {
    it.each([
        ["the card's spot", atCard, "3,270", "3,180"],
        ["a typed spot", atTypedSpot, "4,360", "4,240"],
    ])("copies the picked variant's name, price and premium at %s", (_, products, variantPrice, regularPrice) => {
        const { text, html } = copy(easyCopyRows([row(REGULAR)], [{ productId: PAMP, baseId: REGULAR }], products))
        for (const copied of [text, html]) {
            expect(copied).toContain("PAMP")
            expect(copied).toContain(variantPrice)
            expect(copied).toContain("9.00%")
            expect(copied).not.toContain(regularPrice)
            expect(copied).not.toContain("6.00%")
        }
    })

    it("copies ticked rows with no variant change as before", () => {
        const ticked = [row(BAR_100G), row(REGULAR)]
        const lines = [{ productId: REGULAR }, { productId: BAR_100G }]
        expect(easyCopyRows(ticked, lines, atCard)).toEqual(ticked)
        expect(easyCopyRows(ticked, lines, atTypedSpot).map((p) => p.priceSell)).toEqual([13200, 4240])
    })

    it("changes only the row whose variant was switched", () => {
        const rows = easyCopyRows([row(REGULAR), row(BAR_100G)], [{ productId: PAMP, baseId: REGULAR }, { productId: BAR_100G }], atCard)
        expect(rows.map((p) => p.id)).toEqual([PAMP, BAR_100G])
    })

    it("goes back to the regular row when the variant is switched back", () => {
        expect(easyCopyRows([row(REGULAR)], [{ productId: REGULAR, baseId: REGULAR }], atCard)).toEqual([row(REGULAR)])
    })

    it("ignores a line added by hand that repeats a ticked product with another variant", () => {
        const lines = [{ productId: REGULAR }, { productId: PAMP, baseId: REGULAR }]
        expect(easyCopyRows([row(REGULAR)], lines, atCard)).toEqual([row(REGULAR)])
    })

    it("keeps the ticked row when it has no line or its product is unknown", () => {
        expect(easyCopyRows([row(REGULAR)], [], atCard)).toEqual([row(REGULAR)])
        expect(easyCopyRows([row(REGULAR)], [{ productId: 99, baseId: REGULAR }], atCard)).toEqual([row(REGULAR)])
        expect(easyCopyRows([row(REGULAR)], [], [])).toEqual([row(REGULAR)])
    })
})

describe("easyCopyRows with a premium typed on a Trade line", () => {
    // One troy ounce at a spot of 3000, so the figures are easy to check by hand.
    const weights = [REGULAR, PAMP].map((id) => ({ id, weight: 31.1034768 }))
    const buying = { side: "buying" as const, spot: 3000, products: weights }
    const selling = { side: "selling" as const, spot: 3000, products: weights }

    it("prices the Price side at the typed premium and leaves Buyback alone", () => {
        const [copied] = easyCopyRows([row(REGULAR)], [{ productId: REGULAR, percent: 7.5 }], atCard, buying)
        expect(copied).toMatchObject({ priceSell: 3225, priceSellVatExcl: 3225, spreadSell: 0.075, priceBuy: 2900, spreadBuy: 0.03 })
    })

    it("prices the Buyback side at the typed discount, rounded down, and leaves Price alone", () => {
        const [copied] = easyCopyRows([row(REGULAR)], [{ productId: REGULAR, percent: 2.51 }], atCard, selling)
        expect(copied).toMatchObject({ priceBuy: 2924, spreadBuy: -2.51 / 100, priceSell: 3180, spreadSell: 0.06 })
    })

    it("adds VAT to the Price but not to the ex. VAT figure", () => {
        const taxed = { ...row(REGULAR), vatRate: 0.23 }
        const [copied] = easyCopyRows([taxed], [{ productId: REGULAR, percent: 10 }], [taxed], buying)
        expect(copied).toMatchObject({ priceSell: 4059, priceSellVatExcl: 3300 })
    })

    it("leaves the table's figures untouched when the line still has the product's own premium", () => {
        expect(easyCopyRows([row(REGULAR)], [{ productId: REGULAR, percent: 6 }], atCard, buying)).toEqual([row(REGULAR)])
    })

    it("prices the picked variant at the premium typed for it", () => {
        const [copied] = easyCopyRows([row(REGULAR)], [{ productId: PAMP, baseId: REGULAR, percent: 10 }], atCard, buying)
        expect(copied).toMatchObject({ id: PAMP, priceSell: 3300, spreadSell: 0.1 })
    })
})

describe("easyCopyRows with the card/cash fee on", () => {
    const buying = { side: "buying" as const, spot: 3000, products: [{ id: REGULAR, weight: 31.1034768 }] }

    it("adds the fee to a typed premium's price, not to the buyback", () => {
        const [copied] = easyCopyRows([row(REGULAR)], [{ productId: REGULAR, percent: 7.5 }], atCard, { ...buying, cardFee: true })
        // 3225 before the fee.
        expect(copied).toMatchObject({ priceSell: 3290, priceSellVatExcl: 3290, priceBuy: 2900 })
    })

    it("does not add it again to a row that already carries it", () => {
        const fee = { ...row(REGULAR), priceSell: 3244 }
        const [copied] = easyCopyRows([fee], [{ productId: REGULAR, percent: 6 }], [fee], { ...buying, cardFee: true })
        expect(copied.priceSell).toBe(3244)
    })
})

describe("easyCopyRows with no row ticked", () => {
    it("copies what the Trade tool is quoting", () => {
        expect(easyCopyRows([], [{ productId: REGULAR }], atCard)).toEqual([row(REGULAR)])
    })

    it("lists a product once when two lines quote it at the same figure", () => {
        expect(easyCopyRows([], [{ productId: REGULAR }, { productId: REGULAR }], atCard)).toEqual([row(REGULAR)])
    })

    it("copies nothing when the tool is empty", () => {
        expect(easyCopyRows([], [], atCard)).toEqual([])
    })
})

describe("rowToUntick", () => {
    it("unticks the row a switched line came from, not the variant it now shows", () => {
        expect(rowToUntick([{ id: 1, productId: PAMP, baseId: REGULAR }], 1)).toBe(REGULAR)
    })

    it("unticks the line's own product when it was never switched", () => {
        expect(rowToUntick([{ id: 1, productId: REGULAR }], 1)).toBe(REGULAR)
    })

    it("keeps the row ticked while another line still uses it", () => {
        expect(rowToUntick([{ id: 1, productId: PAMP, baseId: REGULAR }, { id: 2, productId: REGULAR }], 1)).toBeNull()
    })
})
