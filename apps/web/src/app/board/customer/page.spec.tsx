// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react"
import { MemoryRouter } from "react-router-dom"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import CustomerScreenPage from "./page"
import { MARKET_CLOSED_NOTICE, OUT_OF_DATE_NOTICE, priceNotice } from "./price-notice"

const market = vi.hoisted(() => ({ use: vi.fn() }))
vi.mock("@/contexts/auth-context", () => ({ useAuth: () => ({ user: { id: "test-user" } }) }))
vi.mock("@/hooks/use-market-data.hook", () => ({ useMarketData: market.use }))

const product = (id: number, name: string, priceSell: number) => ({
    id,
    sku: `SKU-${id}`,
    name,
    metalType: "GOLD",
    category: "BAR",
    weight: 31.1035,
    priceSell,
    priceBuy: 1911,
    spreadBuy: 0.0211,
    spreadSell: 0.0377,
    stock: 4321,
})

const data = {
    products: [product(1, "1oz Gold Bar", 2077), product(2, "10g Gold Bar", 0)],
    spotPrices: [{ metalType: "GOLD", priceEur: 1999, changePercent: 1.25, isFallback: false }],
    freshness: { state: "fresh" },
    feedStatus: "live",
    degradedMetals: [],
    snapshotAt: "2026-01-05T10:00:00.000Z",
    loading: false,
    error: null,
}

function show(over: Partial<Record<keyof typeof data, unknown>> = {}) {
    market.use.mockReturnValue({ ...data, ...over })
    return render(
        <MemoryRouter>
            <CustomerScreenPage />
        </MemoryRouter>,
    )
}

describe("customer screen", () => {
    beforeEach(() => localStorage.clear())
    afterEach(cleanup)

    it("shows selling prices and nothing about buyback, spot, premium or stock", () => {
        const { container } = show()
        expect(screen.getByText("€2,077")).toBeTruthy()
        expect(screen.getByText("Ask us")).toBeTruthy()
        const text = container.innerHTML
        expect(text).not.toMatch(/buyback|premium|discount|margin|spread|stock/i)
        expect(text).not.toMatch(/1,911|1,999|4321|1\.25|2\.11|3\.77/)
    })

    it("has no links to other pages and asks the price hook for no pop-ups", () => {
        show()
        expect(screen.queryAllByRole("link")).toEqual([])
        expect(market.use).toHaveBeenCalledWith({ customerFacing: true })
    })

    it("says nothing about age while prices are current", () => {
        show()
        expect(screen.queryByRole("status")).toBeNull()
    })

    it("says when prices may be out of date", () => {
        show({ feedStatus: "offline" })
        expect(screen.getByRole("status").textContent).toBe(OUT_OF_DATE_NOTICE)
    })

    it("says prices are unavailable when nothing loaded", () => {
        show({ products: [], error: new Error("down"), feedStatus: "offline" })
        expect(screen.getByText(/not available right now/)).toBeTruthy()
    })
})

describe("priceNotice", () => {
    const base = { freshness: "fresh", feedStatus: "live", failed: false, metalDoubtful: false } as const

    it("warns for old, unknown, failed or fallback prices and names a closed market", () => {
        expect(priceNotice(base)).toBeNull()
        expect(priceNotice({ ...base, feedStatus: "retrying" })).toBeNull()
        for (const freshness of ["late", "stale", "unknown"] as const) expect(priceNotice({ ...base, freshness })).toBe(OUT_OF_DATE_NOTICE)
        expect(priceNotice({ ...base, failed: true })).toBe(OUT_OF_DATE_NOTICE)
        expect(priceNotice({ ...base, metalDoubtful: true })).toBe(OUT_OF_DATE_NOTICE)
        expect(priceNotice({ ...base, freshness: "closed" })).toBe(MARKET_CLOSED_NOTICE)
        expect(priceNotice({ ...base, freshness: "closed", feedStatus: "offline" })).toBe(OUT_OF_DATE_NOTICE)
    })
})
