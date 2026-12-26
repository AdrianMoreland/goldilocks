// @vitest-environment jsdom
import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { preview } from "@/config/features"
import { TooltipProvider } from "@/components/ui/tooltip"
import { DataTable } from "./data-table2"
import { applyPriceScope } from "./clipboard-table"
import type { DetailLevelSwitch } from "./product-filter-bar"
import type { Product } from "@/lib/types"

const { openWithProduct, setRowSelection, copySource, who, narrow } = vi.hoisted(() => ({
    openWithProduct: vi.fn(),
    setRowSelection: vi.fn(),
    copySource: { current: null as null | { visibleColumnIds: string[]; simple?: boolean } },
    who: { admin: false, stock: true },
    narrow: { value: false },
}))

vi.mock("@/contexts/auth-context", () => ({ useAuth: () => ({ user: { id: "u1" }, isAdmin: who.admin }) }))
vi.mock("@/api/permissions.api", () => ({ useMyPermissions: () => ({ can: () => who.stock }) }))
vi.mock("@/hooks/use-user-preference.hook", () => ({ useUserPreference: (_: string, initial: unknown) => [initial, vi.fn()] }))
vi.mock("@/hooks/use-media-query.hook", () => ({ useMediaQuery: () => narrow.value }))
vi.mock("./stock-flag", () => ({ StockFlag: () => null }))
vi.mock("./edit-product-dialog", () => ({ EditProductDialog: () => <div role="dialog">Edit product</div> }))
vi.mock("../../context/pricing-tools-context", () => ({
    usePricingTools: () => ({
        openWithProduct,
        setActiveMetal: vi.fn(),
        rowSelection: {},
        setRowSelection,
        tableCopySource: copySource,
        pendingTradeList: null,
        cardFee: false,
        setCardFee: vi.fn(),
    }),
}))
vi.mock("../../context/spot-prices-context", () => ({ useSpotPrices: () => ({ overriddenMetals: [], displayPrices: {} }) }))

const products = [
    {
        id: 1, sku: "SKU-1", name: "1oz Gold Bar", metalType: "GOLD", category: "BAR", weight: 31.1035, stock: 5,
        marketValue: 2000, priceSell: 2070, priceSellVatExcl: 2070, priceBuy: 1960, spreadSell: 0.035, spreadBuy: 0.02, vatRate: 0,
    },
] as unknown as Product[]

const level = (value: "simple" | "detailed", onChange = vi.fn()): DetailLevelSwitch => ({ value, ready: true, onChange })
const show = (detailLevel?: DetailLevelSwitch) =>
    render(
        <TooltipProvider>
            <DataTable data={products} detailLevel={detailLevel} />
        </TooltipProvider>,
    )
const headers = () => screen.getAllByRole("columnheader").map((th) => th.textContent)
const productRow = () => screen.getByRole("row", { name: /1oz Bar/ })

beforeEach(() => localStorage.clear())
afterEach(() => {
    preview.v08 = false
    who.admin = false
    who.stock = true
    narrow.value = false
    openWithProduct.mockClear()
    setRowSelection.mockClear()
})

describe("calmer pricing table (v08)", () => {
    it("switch off: every column, no switch, the name opens the Product tab and no row detail", async () => {
        show()
        expect(headers()).toEqual(["", "Product", "Price", "Premium", "Buyback", "Discount", ""])
        expect(screen.queryByRole("group", { name: "Detail level" })).toBeNull()
        await userEvent.click(within(productRow()).getByRole("button", { name: "1oz Bar" }))
        expect(openWithProduct).toHaveBeenCalledTimes(1)
        await userEvent.click(within(productRow()).getByText("€2,070"))
        expect(screen.queryByText("Copy price")).toBeNull()
        expect(copySource.current?.simple).toBe(false)
    })

    it("switch on, Simple: tick, Product, Price and Buyback, and the copy holds the same", () => {
        preview.v08 = true
        show(level("simple"))
        expect(headers()).toEqual(["", "Product", "Price", "Buyback"])
        expect(screen.queryByRole("button", { name: /Columns/ })).toBeNull()
        expect(copySource.current).toMatchObject({ visibleColumnIds: ["select", "name", "priceSell", "priceBuy"], simple: true })
    })

    it("switch on, Detailed: the columns and the column choice as before, and the switch saves", async () => {
        preview.v08 = true
        const onChange = vi.fn()
        show(level("detailed", onChange))
        expect(headers()).toEqual(["", "Product", "Price", "Premium", "Buyback", "Discount", ""])
        expect(screen.getByRole("button", { name: /Columns/ })).toBeInTheDocument()
        await userEvent.click(screen.getByRole("radio", { name: "Simple" }))
        expect(onChange).toHaveBeenCalledWith("simple")
    })

    it("switch on: a row or its name opens the detail; the tick does not", async () => {
        preview.v08 = true
        show(level("simple"))
        await userEvent.click(within(productRow()).getByRole("checkbox", { name: "Select row" }))
        expect(screen.queryByText("Copy price")).toBeNull()

        await userEvent.click(within(productRow()).getByText("€2,070"))
        const detail = screen.getByText("Copy price").closest("tr")!
        for (const label of ["Premium", "Discount", "VAT", "Stock", "Weight"]) expect(within(detail).getByText(label)).toBeInTheDocument()
        expect(within(detail).queryByRole("button", { name: "Edit" })).toBeNull()

        await userEvent.click(within(productRow()).getByRole("button", { name: "1oz Bar" }))
        expect(screen.queryByText("Copy price")).toBeNull()
        expect(openWithProduct).not.toHaveBeenCalled()
    })

    it("switch on: stock only for those allowed, Edit only for admins", async () => {
        preview.v08 = true
        who.stock = false
        who.admin = true
        show(level("simple"))
        await userEvent.click(within(productRow()).getByText("€1,960"))
        const detail = screen.getByText("Copy price").closest("tr")!
        expect(within(detail).queryByText("Stock")).toBeNull()
        await userEvent.click(within(detail).getByRole("button", { name: "Edit" }))
        expect(screen.getByRole("dialog")).toBeInTheDocument()
    })

    it.each([false, true])("phone, switch %s: the extra facts show only with it on", async (on) => {
        preview.v08 = on
        narrow.value = true
        show(on ? level("simple") : undefined)
        await userEvent.click(screen.getByRole("button", { name: /1oz Bar/ }))
        expect(screen.queryByText("VAT") !== null).toBe(on)
        expect(screen.queryByText("Stock") !== null).toBe(on)
    })

    it("a Simple copy with a price scope adds no percentages; a Detailed one is unchanged", () => {
        const both = { price: true, buyback: true }
        expect(applyPriceScope(["name", "priceSell", "priceBuy"], both, true)).toEqual(["name", "priceSell", "priceBuy"])
        expect(applyPriceScope(["name", "priceSell", "priceBuy"], both)).toEqual(["name", "priceSell", "spreadSell", "priceBuy", "spreadBuy"])
    })
})
