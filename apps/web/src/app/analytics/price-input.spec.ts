import { describe, expect, it } from "vitest"
import { parsePrice } from "./price-input"

describe("parsePrice", () => {
    it.each([
        ["3500", 3500],
        ["3,500", 3500],
        ["3,500.50", 3500.5],
        [" 25.5 ", 25.5],
        ["1,000,000", 1_000_000],
    ])("reads %j as %d", (text, value) => {
        expect(parsePrice(text)).toBe(value)
    })

    it.each(["", "0", "3,50", "3.500", "3.500,00", "35,00", "3 500", "-5", "1e3", "€3500", "1,000,001"])("refuses %j", (text) => {
        expect(parsePrice(text)).toBeNull()
    })
})
