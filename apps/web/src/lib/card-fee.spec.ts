import { describe, expect, it } from "vitest"
import type { NotebookQuote, TradeCartResponse } from "@goldilocks/shared-types"
import { feeCart, feeProducts, feeQuote } from "./card-fee"

const product = { id: 1, priceSell: 3816, priceSellVatExcl: 3816, priceBuy: 3500, spreadSell: 0.06 }

const cart = (transactionType: "buying" | "selling"): TradeCartResponse => ({
    metalType: "GOLD",
    transactionType,
    spot: 3600,
    lines: [{ productId: 1, product: "1oz Gold Bar", sku: "A", weight: 31.1, quantity: 3, percent: 6, unitPrice: 3816, lineTotal: 11448 }],
    totalWeight: 93.3,
    averagePerGram: 11448 / 93.3,
    totalPrice: 11448,
})

describe("feeProducts", () => {
    it("raises the selling prices and leaves buyback and premium alone", () => {
        expect(feeProducts([product])).toEqual([{ ...product, priceSell: 3893, priceSellVatExcl: 3893 }])
    })
})

describe("feeCart", () => {
    it("adds the fee to each unit, then multiplies, so every copy of the price agrees", () => {
        const fee = feeCart(cart("buying"))
        expect(fee.lines[0]).toMatchObject({ unitPrice: 3893, lineTotal: 11679, percent: 6 })
        expect(fee.totalPrice).toBe(11679)
        expect(fee.averagePerGram).toBeCloseTo(11679 / 93.3, 8)
    })

    it("leaves a buyback untouched", () => {
        expect(feeCart(cart("selling"))).toEqual(cart("selling"))
    })
})

describe("feeQuote", () => {
    const quote = (side: "buying" | "selling") => ({ side, total: 11448, lines: cart(side).lines }) as unknown as NotebookQuote

    it("adds the fee to a saved price quote and its total", () => {
        const fee = feeQuote(quote("buying"))
        expect(fee.total).toBe(11679)
        expect(fee.lines[0]).toMatchObject({ unitPrice: 3893, lineTotal: 11679 })
    })

    it("leaves a saved buyback untouched", () => {
        expect(feeQuote(quote("selling"))).toEqual(quote("selling"))
    })
})
