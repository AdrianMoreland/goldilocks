import { describe, expect, it } from "vitest"
import { productMenu } from "./product-menu"

const p = (name: string) => ({ name })

describe("productMenu", () => {
    it("lists bars first, then each coin family with its weights, unnamed coins last", () => {
        const menu = productMenu([p("1/10oz Coin"), p("1 oz Gold Krugerrand"), p("1 oz Gold Bar"), p("Full Sovereign"), p("1/2oz Krugerrand"), p("100 g Gold Bar")])
        expect(menu.map((e) => (e.kind === "product" ? e.product.name : `${e.family}: ${e.products.map((x) => x.name).join(", ")}`))).toEqual([
            "1 oz Gold Bar",
            "100 g Gold Bar",
            "Krugerrand: 1 oz Gold Krugerrand, 1/2oz Krugerrand",
            "Sovereign: Full Sovereign",
            "Other coins: 1/10oz Coin",
        ])
    })
})
