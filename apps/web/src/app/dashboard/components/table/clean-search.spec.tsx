// @vitest-environment jsdom
import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { preview } from "@/config/features"
import { DataTable } from "./data-table2"
import type { Product } from "@/lib/types"

vi.mock("@/contexts/auth-context", () => ({ useAuth: () => ({ user: { id: "u1" } }) }))
vi.mock("@/hooks/use-user-preference.hook", () => ({ useUserPreference: (_: string, initial: unknown) => [initial, vi.fn()] }))
vi.mock("@/hooks/use-media-query.hook", () => ({ useMediaQuery: () => true }))
vi.mock("../../context/pricing-tools-context", () => ({
    usePricingTools: () => ({
        setActiveMetal: vi.fn(),
        rowSelection: {},
        setRowSelection: vi.fn(),
        tableCopySource: { current: null },
        pendingTradeList: null,
        cardFee: false,
        setCardFee: vi.fn(),
    }),
}))
vi.mock("../../context/spot-prices-context", () => ({ useSpotPrices: () => ({ overriddenMetals: [], displayPrices: {} }) }))
vi.mock("./product-filter-bar", () => ({
    ProductFilterBar: ({ search, onSearchChange }: { search: string; onSearchChange: (v: string) => void }) => (
        <input aria-label="search" value={search} onChange={(e) => onSearchChange(e.target.value)} />
    ),
}))
vi.mock("./mobile-product-list", () => ({
    MobileProductList: ({ table }: { table: { getRowModel: () => { rows: { original: { name: string } }[] } } }) => (
        <ul>
            {table.getRowModel().rows.map((r) => (
                <li key={r.original.name}>{r.original.name}</li>
            ))}
        </ul>
    ),
}))

const product = (id: number, name: string, category: "BAR" | "COIN") =>
    ({ id, sku: `SKU-${id}`, name, metalType: "GOLD", category, weight: 31.1, priceSell: 2000, priceBuy: 1900, spreadSell: 0.03, spreadBuy: 0.02, vatRate: 0 }) as unknown as Product
const products = [product(1, "Test Bar", "BAR"), product(2, "Test Coin", "COIN")]

const SEARCH_KEY = "product-table:u1:search"
const FILTERS_KEY = "product-table:u1:filters"
const searchBox = () => screen.getByLabelText<HTMLInputElement>("search")
const rows = () => screen.queryAllByRole("listitem").map((li) => li.textContent)

beforeEach(() => localStorage.clear())
afterEach(() => {
    preview.v02 = false
})

describe("search between visits", () => {
    it("switch off: the saved search comes back and there is no bar", async () => {
        const first = render(<DataTable data={products} />)
        await userEvent.type(searchBox(), "coin")
        first.unmount()

        render(<DataTable data={products} />)
        expect(searchBox().value).toBe("coin")
        expect(rows()).toEqual(["Test Coin"])
        expect(screen.queryByRole("button", { name: "Show all" })).not.toBeInTheDocument()
    })

    it("switch on: an old saved search is ignored and a new one is not saved", async () => {
        preview.v02 = true
        localStorage.setItem(SEARCH_KEY, JSON.stringify("bar"))

        const first = render(<DataTable data={products} />)
        expect(searchBox().value).toBe("")
        expect(rows()).toHaveLength(2)

        await userEvent.type(searchBox(), "coin")
        expect(screen.getByRole("status")).toHaveTextContent("Showing 1 of 2 products")
        expect(localStorage.getItem(SEARCH_KEY)).toBe(JSON.stringify("bar"))
        first.unmount()

        render(<DataTable data={products} />)
        expect(searchBox().value).toBe("")
        expect(rows()).toHaveLength(2)
        expect(screen.queryByRole("status")).not.toBeInTheDocument()
    })

    it("switch on: a saved filter stays, the bar names it and Show all clears it", async () => {
        preview.v02 = true
        localStorage.setItem(FILTERS_KEY, JSON.stringify([{ id: "productType", value: ["coin"] }]))

        render(<DataTable data={products} />)
        expect(screen.getByRole("status")).toHaveTextContent("Showing 1 of 2 products")

        await userEvent.click(screen.getByRole("button", { name: "Show all" }))
        expect(rows()).toHaveLength(2)
        expect(screen.queryByRole("status")).not.toBeInTheDocument()
    })
})
