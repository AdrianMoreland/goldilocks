// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { cleanup, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { preview } from "@/config/features"
import { queryKeys } from "@/lib/query-keys"
import { TooltipProvider } from "@/components/ui/tooltip"
import { PricingToolsPanel } from "../pricing-tools/pricing-tools-panel"
import { DataTable } from "./data-table2"
import type { Product } from "@/lib/types"

const { openWithProduct, openInTrade, added, tools, narrow, who } = vi.hoisted(() => ({
    who: { stock: true },
    openWithProduct: vi.fn(),
    openInTrade: vi.fn(),
    added: vi.fn(),
    tools: { cardFee: false, activeTab: "trade" },
    narrow: { value: false },
}))

vi.mock("@/contexts/auth-context", () => ({ useAuth: () => ({ user: { id: "u1" }, isAdmin: false }) }))
vi.mock("@/api/permissions.api", () => ({ useMyPermissions: () => ({ can: () => who.stock }) }))
vi.mock("@/hooks/use-user-preference.hook", () => ({ useUserPreference: (_: string, initial: unknown) => [initial, vi.fn()] }))
vi.mock("@/hooks/use-media-query.hook", () => ({ useMediaQuery: () => narrow.value }))
vi.mock("@/contexts/docks-context", () => ({ useAssistantDock: () => ({ open: false }), useOptionalAssistantDock: () => null }))
vi.mock("@/lib/notebook-channel", () => ({ serveNotebook: () => () => {} }))
vi.mock("./stock-flag", () => ({ StockFlag: () => null }))
vi.mock("@/hooks/use-add-to-quote.hook", () => ({ useAddToQuote: () => added }))
vi.mock("../pricing-tools/product-tab", () => ({ ProductTab: () => <div>product tab body</div> }))
vi.mock("../pricing-tools/trade-tab", () => ({ TradeTab: () => <div>trade tab body</div> }))
vi.mock("../pricing-tools/portfolio-tab", () => ({ PortfolioTab: () => null }))
vi.mock("../pricing-tools/calculators-tab", () => ({ CalculatorsTab: () => null }))
vi.mock("../pricing-tools/settings-tab", () => ({ SettingsTab: () => null }))
vi.mock("../pricing-tools/use-gone-entries", () => ({ useGoneEntries: () => ({ calculators: false, settings: false }) }))
vi.mock("../../context/pricing-tools-context", () => ({
    SIDE_PANEL_WIDTH: 384,
    useTradeStore: () => ({ items: [] }),
    usePricingTools: () => ({
        open: true,
        activeTab: tools.activeTab,
        activeMetal: "GOLD",
        selectedProduct: null,
        openWithProduct,
        openInTrade,
        setActiveTab: vi.fn(),
        toggleOpen: vi.fn(),
        setActiveMetal: vi.fn(),
        rowSelection: {},
        setRowSelection: vi.fn(),
        tableCopySource: { current: null },
        tradeListRef: { current: null },
        pendingTradeList: null,
        cardFee: tools.cardFee,
        setCardFee: vi.fn(),
    }),
}))
vi.mock("../../context/spot-prices-context", () => ({ useSpotPrices: () => ({ overriddenMetals: [], displayPrices: {} }) }))

const products = [
    {
        id: 1, sku: "SKU-1", name: "1oz Gold Bar", metalType: "GOLD", category: "BAR", weight: 31.1035, stock: 5,
        marketValue: 2000, priceSell: 2070, priceSellVatExcl: 2000, priceBuy: 1960, spreadSell: 0.035, spreadBuy: 0.02, vatRate: 0,
        description: "Invented note.", updatedAt: "2026-03-02T10:15:00.000Z",
    },
] as unknown as Product[]

const show = () => {
    const client = new QueryClient()
    client.setQueryData(queryKeys.marketData.all, { products })
    return render(
        <QueryClientProvider client={client}>
            <TooltipProvider>
                <DataTable data={products} />
                <PricingToolsPanel />
            </TooltipProvider>
        </QueryClientProvider>,
    )
}
const tabs = () => screen.getAllByRole("tab").filter((t) => ["Product", "Quote", "Trade", "Portfolio", "Calculators"].includes(t.textContent!)).map((t) => t.textContent)
const name = () => within(screen.getByRole("row", { name: /1oz Bar/ })).getByRole("button", { name: "1oz Bar" })
const fact = (label: string) => screen.getByText(label, { selector: "[data-row-detail] .gap-2 > span:first-child, [data-row-detail] .gap-2 > span:first-child *" }).parentElement!.textContent!.slice(label.length)

beforeEach(() => {
    localStorage.clear()
    window.matchMedia = () => ({ matches: false }) as MediaQueryList
    Element.prototype.scrollIntoView = vi.fn()
})
afterEach(() => {
    preview.v10 = false
    preview.v09 = false
    tools.cardFee = false
    tools.activeTab = "trade"
    narrow.value = false
    who.stock = true
    cleanup()
    vi.clearAllMocks()
})

describe("switch off: the Product tab as before", () => {
    it("keeps the tab, and a product's name opens it", async () => {
        tools.activeTab = "product"
        show()
        expect(tabs()).toEqual(["Product", "Trade", "Portfolio", "Calculators"])
        expect(screen.getByText("product tab body")).toBeTruthy()
        await userEvent.click(name())
        expect(openWithProduct).toHaveBeenCalledTimes(1)
        expect(screen.queryByText("SKU")).toBeNull()
        expect(screen.queryByRole("button", { name: "Add to Quote" })).toBeNull()
    })
})

describe("switch on: no Product tab, its facts are in the row detail", () => {
    beforeEach(() => {
        preview.v10 = true
    })

    it("drops the tab", () => {
        show()
        expect(tabs()).toEqual(["Quote", "Calculators"])
        expect(screen.queryByText("product tab body")).toBeNull()
        expect(screen.getByText("trade tab body")).toBeTruthy()
    })

    it("opens every fact under the row, without v08", async () => {
        show()
        await userEvent.click(name())
        expect(openWithProduct).not.toHaveBeenCalled()
        const expected: Record<string, string> = {
            SKU: "SKU-1",
            Weight: "31.10 g",
            Stock: "5",
            Price: "€2,070",
            Buyback: "€1,960",
            "Market value": "€2,000",
            Premium: "3.50%",
            Discount: "2.00%",
            "Spread %": "5.61%",
            "€/gram (price)": "€66.55",
            "€/gram (buyback)": "€63.02",
            VAT: "0.00%",
            "VAT amount": "€70",
        }
        for (const [label, value] of Object.entries(expected)) expect(fact(label), label).toBe(value)
        expect(screen.getByText("Spread (price − buyback)").closest("div")!.textContent).toContain("€110")
        expect(screen.getByText("Invented note.")).toBeTruthy()
        expect(screen.getByText(/^Last updated 2 Mar 2026/)).toBeTruthy()
        expect(screen.getByTitle("Market value")).toBeTruthy()
    })

    it("shows no stock to someone who may not see it, and no Edit to someone who is not an admin", async () => {
        who.stock = false
        show()
        await userEvent.click(name())
        expect(screen.getByText("SKU")).toBeTruthy()
        expect(screen.queryByText("Stock")).toBeNull()
        expect(screen.queryByRole("button", { name: "Edit" })).toBeNull()
    })

    it("says when the card fee is in the price", async () => {
        tools.cardFee = true
        show()
        await userEvent.click(name())
        expect(fact("Premium")).toBe("3.50%, +2% fee")
    })

    it("Add to Quote makes it the metal's line, as the tab did", async () => {
        show()
        await userEvent.click(name())
        await userEvent.click(screen.getByRole("button", { name: "Add to Quote" }))
        expect(openInTrade).toHaveBeenCalledWith(expect.objectContaining({ id: 1, metalType: "GOLD" }))
    })

    it("with v09, Add to Quote adds one, as the row's button does", async () => {
        preview.v09 = true
        show()
        await userEvent.click(name())
        await userEvent.click(screen.getByRole("button", { name: "Add to Quote" }))
        expect(added).toHaveBeenCalledWith(expect.objectContaining({ id: 1 }))
        expect(openInTrade).not.toHaveBeenCalled()
    })

    it("on a phone, the opened row has them too", async () => {
        narrow.value = true
        show()
        await userEvent.click(screen.getByRole("button", { name: /^1oz Bar/ }))
        for (const label of ["SKU", "Stock", "Weight", "VAT amount", "€/gram (price)", "Spread %"]) {
            expect(screen.getByText(label), label).toBeTruthy()
        }
        expect(screen.getByText("Invented note.")).toBeTruthy()
    })
})
