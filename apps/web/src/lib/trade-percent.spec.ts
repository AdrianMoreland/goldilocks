import { describe, expect, it } from "vitest"
import type { TradeProduct } from "@goldilocks/shared-types"
import { repriceItems } from "./trade-percent"

const products: TradeProduct[] = [
    { id: 1, sku: "A", name: "1oz Gold Bar", weight: 31.1, metalType: "GOLD", premiumPct: 5, discountPct: 2 },
]
const items = [
    { productId: 1, percent: 5 },
    { productId: 1, percent: 3.5 },
]
const price = { side: "buying" as const, delta: 0 }

describe("repriceItems", () => {
    it("on a market-mode change keeps a hand-typed percentage and moves the default ones", () => {
        const volatile = { side: "buying" as const, delta: 0.5 }
        const on = repriceItems(items, products, price, volatile)
        expect(on.map((i) => i.percent)).toEqual([5.5, 3.5])
        expect(repriceItems(on, products, volatile, price).map((i) => i.percent)).toEqual([5, 3.5])
    })

    it("re-defaults every line when Price and Buyback are flipped", () => {
        const flipped = repriceItems(items, products, price, { side: "selling", delta: 0 })
        expect(flipped.map((i) => i.percent)).toEqual([2, 2])
    })

    it("changes nothing when neither side nor mode changed", () => {
        expect(repriceItems(items, products, price, price)).toBe(items)
    })
})
