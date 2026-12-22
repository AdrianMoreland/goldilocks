import { describe, expect, it } from "vitest"
import type { Product } from "@goldilocks/shared-types"
import { buildClipboardPayload, toExportableColumnIds } from "../components/table/clipboard-table"
import { buildDisplayProducts } from "../components/table/product-grouping"
import { easyCopyRows } from "./easy-copy-rows"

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
