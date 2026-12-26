// @vitest-environment jsdom
import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { preview } from "@/config/features"
import { DataTable } from "./data-table2"
import type { Product } from "@/lib/types"

const { copied, ticked } = vi.hoisted(() => ({ copied: vi.fn(), ticked: { value: {} as Record<string, boolean> } }))

vi.mock("@/contexts/auth-context", () => ({ useAuth: () => ({ user: { id: "u1" } }) }))
vi.mock("@/hooks/use-user-preference.hook", () => ({ useUserPreference: (_: string, initial: unknown) => [initial, vi.fn()] }))
vi.mock("@/hooks/use-media-query.hook", () => ({ useMediaQuery: () => true }))
vi.mock("../../context/pricing-tools-context", () => ({
    usePricingTools: () => ({
        setActiveMetal: vi.fn(),
        rowSelection: ticked.value,
        setRowSelection: vi.fn(),
        tableCopySource: { current: null },
        pendingTradeList: null,
        cardFee: false,
        setCardFee: vi.fn(),
    }),
}))
vi.mock("../../context/spot-prices-context", () => ({ useSpotPrices: () => ({ overriddenMetals: [], displayPrices: {} }) }))
vi.mock("./copy-rows-button", () => ({ copyRowsToClipboard: copied }))
vi.mock("./product-filter-bar", () => ({
    ProductFilterBar: ({ search, onSearchChange, onCopy }: { search: string; onSearchChange: (v: string) => void; onCopy: () => void }) => (
        <>
            <input aria-label="search" value={search} onChange={(e) => onSearchChange(e.target.value)} />
            <button onClick={onCopy}>Copy</button>
        </>
    ),
}))
vi.mock("./mobile-product-list", () => ({
    MobileProductList: ({ table, metalHeadings }: { table: { getRowModel: () => { rows: { original: { name: string; metalType: string } }[] } }; metalHeadings?: boolean }) => (
        <ul data-headings={String(!!metalHeadings)}>
            {table.getRowModel().rows.map((r) => (
                <li key={r.original.metalType + r.original.name}>{`${r.original.metalType} ${r.original.name}`}</li>
            ))}
        </ul>
    ),
}))

const product = (id: number, name: string, metalType: string, weight: number) =>
    ({ id, sku: `SKU-${id}`, name, metalType, category: "BAR", weight, priceSell: 2000 + id, priceBuy: 1900, spreadSell: 0.03, spreadBuy: 0.02, vatRate: 0 }) as unknown as Product
const products = [
    product(1, "1 kg Silver Bar", "SILVER", 1000),
    product(2, "1 kg Gold Bar", "GOLD", 1000),
    product(3, "100 g Gold Bar", "GOLD", 100),
    product(4, "100 g Gold CombiBar", "GOLD", 100),
]
const type = (text: string) => userEvent.type(screen.getByLabelText("search"), text)
const rows = () => screen.queryAllByRole("listitem").map((li) => li.textContent)

beforeEach(() => localStorage.clear())
afterEach(() => {
    preview.v01 = false
    preview.v02 = false
    ticked.value = {}
})

describe("forgiving search (v01)", () => {
    it("switch off: only the metal on screen, in the order typed", async () => {
        render(<DataTable data={products} />)
        await type("kilo")
        expect(rows()).toEqual([])
        await userEvent.clear(screen.getByLabelText("search"))
        await type("1kg")
        expect(rows()).toEqual(["GOLD 1kg Bar"])
        expect(screen.getByRole("list")).toHaveAttribute("data-headings", "false")
    })

    it("switch on: every metal, gold first, and a metal pick clears it", async () => {
        preview.v01 = true
        const view = render(<DataTable data={products} metalPicks={0} />)
        await type("kilo")
        expect(rows()).toEqual(["GOLD 1kg Bar", "SILVER 1kg Bar"])
        expect(screen.getByRole("list")).toHaveAttribute("data-headings", "true")

        view.rerender(<DataTable data={products} metalPicks={1} />)
        expect(screen.getByLabelText<HTMLInputElement>("search").value).toBe("")
        expect(rows()).toEqual(["GOLD 100g Bar", "GOLD 1kg Bar"])
    })

    it("switch on: ticked rows of two metals are copied with their metal and unchanged figures", async () => {
        preview.v01 = true
        ticked.value = { "1": true, "2": true }
        render(<DataTable data={products} />)
        await type("kilo")
        await userEvent.click(screen.getByRole("button", { name: "Copy" }))
        const [sent] = copied.mock.lastCall as [{ name: string; priceSell: number }[]]
        expect(sent.map((p) => [p.name, p.priceSell]).sort()).toEqual([["1kg Gold Bar", 2002], ["1kg Silver Bar", 2001]])
    })

    it("switch on: the bar does not offer to show all when that would show fewer", async () => {
        preview.v01 = true
        preview.v02 = true
        render(<DataTable data={products} />)
        await type("100g")
        expect(screen.getByRole("status")).toHaveTextContent("Showing 2 products")
        await userEvent.click(screen.getByRole("button", { name: "Clear search" }))
        expect(rows()).toEqual(["GOLD 100g Bar", "GOLD 1kg Bar"])
    })
})
