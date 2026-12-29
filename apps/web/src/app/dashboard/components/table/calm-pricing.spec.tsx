// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { preview } from "@/config/features"
import { queryKeys } from "@/lib/query-keys"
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
vi.mock("./edit-product-dialog", () => ({ EditProductDialog: ({ product }: { product: { name: string } }) => <div role="dialog">{product.name}</div> }))
const { added, listed } = vi.hoisted(() => ({ added: vi.fn(), listed: { ids: [] as number[] } }))
vi.mock("@/hooks/use-add-to-quote.hook", () => ({ useAddToQuote: () => added }))
vi.mock("../../context/pricing-tools-context", () => ({
    useTradeStore: () => ({ items: listed.ids.map((productId) => ({ productId })) }),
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
const show = (detailLevel?: DetailLevelSwitch) => {
    const client = new QueryClient()
    client.setQueryData(queryKeys.marketData.all, { products })
    return render(
        <QueryClientProvider client={client}>
            <TooltipProvider>
                <DataTable data={products} detailLevel={detailLevel} />
            </TooltipProvider>
        </QueryClientProvider>,
    )
}
const headers = () => screen.getAllByRole("columnheader").map((th) => th.textContent)
const productRow = () => screen.getByRole("row", { name: /1oz Bar/ })

beforeEach(() => {
    localStorage.clear()
    // jsdom has no scrolling; the highlighted row scrolls itself into view.
    Element.prototype.scrollIntoView = vi.fn()
    // Nor a ResizeObserver, which a tooltip's arrow asks for: one opens when the pointer rests on a tick in a slow run.
    globalThis.ResizeObserver ??= class {
        observe() {}
        unobserve() {}
        disconnect() {}
    }
})
afterEach(() => {
    preview.v08 = false
    preview.v09 = false
    listed.ids = []
    added.mockClear()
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

    it("switch on: after a mouse click on a name, Enter ticks the highlighted row; Tab then Enter still opens", async () => {
        preview.v08 = true
        show(level("simple"))
        const name = () => within(productRow()).getByRole("button", { name: "1oz Bar" })

        await userEvent.click(name())
        expect(name()).not.toHaveFocus()
        await userEvent.keyboard("{ArrowDown}{Enter}")
        expect(screen.getByText("Copy price")).toBeInTheDocument()
        expect(setRowSelection).toHaveBeenCalledTimes(1)

        name().focus()
        await userEvent.keyboard("{Enter}")
        expect(screen.queryByText("Copy price")).toBeNull()
        expect(name()).toHaveFocus()
        expect(setRowSelection).toHaveBeenCalledTimes(1)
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
        // The stored name, not the shortened one the table shows: saving must not rename the product.
        expect(screen.getByRole("dialog")).toHaveTextContent("1oz Gold Bar")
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

describe("Add to quote button (v09)", () => {
    const button = () => screen.queryByRole("button", { name: /^Add (to quote|another)/ })

    it("switch off: no button, and the tick column as before", () => {
        show(level("detailed"))
        expect(button()).toBeNull()
        expect(headers()[0]).toBe("")
        expect(screen.getByRole("checkbox", { name: "Select row" })).toBeInTheDocument()
    })

    it("switch on, Detailed or with no Simple view: the button beside the ticks, saying what a press does", async () => {
        preview.v09 = true
        show()
        expect(headers()).toEqual(["", "Product", "Price", "Premium", "Buyback", "Discount", "Quote", ""])
        expect(screen.getByRole("checkbox", { name: "Select row" })).toBeInTheDocument()
        await userEvent.click(screen.getByRole("button", { name: "Add to quote: 1oz Bar" }))
        expect(added).toHaveBeenCalledWith(expect.objectContaining({ id: 1, metalType: "GOLD" }))
    })

    it("switch on: a product already in the quote says Add another", () => {
        preview.v09 = true
        listed.ids = [1]
        show()
        expect(screen.getByRole("button", { name: "Add another: 1oz Bar" })).toBeInTheDocument()
    })

    it("switch on, Simple: no ticks, and Enter adds the highlighted row", async () => {
        preview.v08 = true
        preview.v09 = true
        show(level("simple"))
        expect(headers()).toEqual(["Product", "Price", "Buyback", "Quote"])
        expect(screen.queryByRole("checkbox")).toBeNull()
        await userEvent.keyboard("{ArrowDown}{Enter}")
        expect(added).toHaveBeenCalledTimes(1)
        expect(setRowSelection).not.toHaveBeenCalled()
    })

    it("switch on, Simple: Enter or Space on a focused control is left to it", async () => {
        preview.v08 = true
        preview.v09 = true
        show(level("simple"))
        await userEvent.keyboard("{ArrowDown}")
        screen.getByRole("radio", { name: "Detailed" }).focus()
        await userEvent.keyboard("{Enter} ")
        expect(added).not.toHaveBeenCalled()
    })

    it("phone, switch on: a + on each row; ticking to copy only on Detailed", async () => {
        preview.v08 = true
        preview.v09 = true
        narrow.value = true
        const view = show(level("simple"))
        expect(button()).toBeInTheDocument()
        await userEvent.click(screen.getByRole("button", { name: /^1oz Bar/ }))
        expect(screen.queryByRole("button", { name: "Tick to copy" })).toBeNull()
        view.unmount()

        show(level("detailed"))
        await userEvent.click(screen.getByRole("button", { name: /^1oz Bar/ }))
        expect(screen.getByRole("button", { name: "Tick to copy" })).toBeInTheDocument()
    })
})
