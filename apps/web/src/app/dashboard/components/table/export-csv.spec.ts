import { describe, expect, it } from "vitest"
import { buildProductCsv, productCsvFilename } from "./export-csv"
import type { DisplayProduct } from "./product-grouping"

const product = {
    id: 1,
    name: "1/10oz Coin",
    metalType: "GOLD",
    weight: 3.11,
    marketValue: 350.4,
    priceSell: 1412,
    priceBuy: 340,
    spreadSell: 0.2,
    spreadBuy: -0.015,
} as DisplayProduct

describe("buildProductCsv", () => {
    it("writes the visible columns in order, as the screen shows them, without tick box or menu", () => {
        const csv = buildProductCsv([product], ["select", "name", "priceSell", "spreadSell", "spreadBuy", "weight", "actions"])
        expect(csv).toBe('Product,Price,Premium,Discount,Weight\r\n1/10oz Coin,"€1,412",20.00%,-1.50%,3.11g')
    })

    it("keeps the rows in the order given and stops a name being read as a formula", () => {
        const csv = buildProductCsv([{ ...product, name: "=SUM(A1)" }, product], ["name"])
        expect(csv).toBe("Product\r\n'=SUM(A1)\r\n1/10oz Coin")
    })
})

describe("productCsvFilename", () => {
    it("names the metal, the date and the card fee when it is in the prices", () => {
        const day = new Date(2026, 0, 5)
        expect(productCsvFilename("gold", false, day)).toBe("products-gold-2026-01-05.csv")
        expect(productCsvFilename("silver", true, day)).toBe("products-silver-incl-card-fee-2026-01-05.csv")
    })
})
