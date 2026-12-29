// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { cleanup, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { preview } from "@/config/features"
import { PricingToolsProvider, usePricingTools, useTradeStore } from "../../context/pricing-tools-context"
import { ToolSpotsProvider } from "../../context/tool-spots-context"
import { PricingToolsPanel } from "./pricing-tools-panel"

const market = vi.hoisted(() => ({ delta: 0 }))

// The real Quote is tested elsewhere: here it is the button that opens the window, and the list it would show.
vi.mock("./trade-tab", () => ({
    TradeTab: function Quote() {
        const { setPlanOpen, transactionType, setTransactionType } = usePricingTools()
        const { items } = useTradeStore()
        return (
            <>
                <button type="button" onClick={() => setPlanOpen(true)}>Plan a budget</button>
                <button type="button" onClick={() => setTransactionType(transactionType === "buying" ? "selling" : "buying")}>Flip</button>
                <output>{JSON.stringify(items.map((i) => [i.productId, i.quantity, i.percent]))}</output>
            </>
        )
    },
}))
vi.mock("./settings-tab", () => ({ SettingsTab: () => null }))
vi.mock("./calculators-tab", () => ({ CalculatorsTab: () => null }))
vi.mock("./use-gone-entries", () => ({ useGoneEntries: () => ({ calculators: false, settings: false }) }))
vi.mock("./product-tab", () => ({ ProductTab: () => null }))
vi.mock("./tool-spot-editor", () => ({ ToolSpotEditor: () => null }))
vi.mock("@/lib/notebook-channel", () => ({ serveNotebook: () => () => {} }))
vi.mock("@/contexts/docks-context", () => ({ useAssistantDock: () => ({ open: false }) }))
vi.mock("@/hooks/use-user-preference.hook", () => ({ useUserPreference: (_key: string, initial: unknown) => [initial, vi.fn()] }))
vi.mock("../../context/spot-prices-context", () => ({ useSpotPrices: () => ({ displayPrices: { GOLD: 2000 }, marketPrices: { GOLD: 2000 }, overriddenMetals: [] }) }))
vi.mock("../../context/pricing-settings-context", () => ({ usePricingSettings: () => ({ getAdjustmentDelta: () => market.delta }) }))

const products = [
    { id: 1, sku: "GOLD-1OZ-BAR", name: "1oz Gold Bar", metalType: "GOLD", weight: 31.1035, premiumPct: 3.5, discountPct: 2 },
    { id: 2, sku: "GOLD-COIN", name: "1oz Krugerrand", metalType: "GOLD", weight: 31.1035, premiumPct: 5, discountPct: 2 },
]
const item = (product: string, quantity: number) => ({ product, quantity, weight: 31.1035, totalWeight: 31.1035 * quantity, unitPrice: 2070, totalValue: 2070 * quantity, premium: 3.5, type: "bar", isPriority: false })
const option = {
    strategy: { id: "balanced", name: "Balanced", badge: "Pick", description: "Invented." },
    totalInvested: 10350, unspent: 0, totalGrams: 155.5, averagePerGram: 66.5, averagePremium: 4, pieces: 5,
    largestPositionPercent: 60, flexibilityScore: 50, priorityQuantity: 0, priorityShare: 0,
    items: [item("1oz Gold Bar", 3), item("1oz Krugerrand", 2)],
}
const build = vi.fn(async () => ({ metalType: "GOLD", results: [option] }))
vi.mock("@/api/trade.api", () => ({ useTradeApi: () => ({ getBootstrap: async (metalType: string) => ({ metalType, spot: 2000, products: metalType === "GOLD" ? products : [] }) }) }))
vi.mock("@/api/portfolio.api", () => ({ usePortfolioApi: () => ({ buildPortfolio: build, calculateProfitAnalysis: async () => new Promise(() => {}) }) }))

beforeEach(() => {
    window.matchMedia = () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }) as unknown as MediaQueryList
    globalThis.ResizeObserver = class {
        observe() {}
        unobserve() {}
        disconnect() {}
    }
    market.delta = 0
})
afterEach(() => {
    preview.v10 = false
    cleanup()
    build.mockClear()
})

const show = () =>
    render(
        <QueryClientProvider client={new QueryClient()}>
            <ToolSpotsProvider>
                <PricingToolsProvider>
                    <PricingToolsPanel />
                </PricingToolsProvider>
            </ToolSpotsProvider>
        </QueryClientProvider>,
    )
const quote = () => JSON.parse(document.querySelector("output")!.textContent!)
const budget = () => screen.getByText("Budget (€)").parentElement!.querySelector("input")!

async function buildOptions(user: ReturnType<typeof userEvent.setup>) {
    await user.click(screen.getByRole("button", { name: "Plan a budget" }))
    await user.click(await screen.findByRole("button", { name: "Build portfolio options" }))
    return screen.findByRole("button", { name: "Add to quote: Balanced" })
}

describe("switch off", () => {
    it("keeps the Portfolio tab and opens no window", async () => {
        const user = userEvent.setup()
        show()
        expect(screen.getByRole("tab", { name: "Portfolio" })).toBeTruthy()
        await user.click(screen.getByRole("button", { name: "Plan a budget", hidden: true }))
        expect(screen.queryByRole("dialog", { name: "Plan a budget" })).toBeNull()
    })
})

describe("switch on: Plan a budget", () => {
    beforeEach(() => {
        preview.v10 = true
    })

    it("takes the Portfolio tab out of the panel and holds all three parts", async () => {
        const user = userEvent.setup()
        show()
        expect(screen.queryByRole("tab", { name: "Portfolio" })).toBeNull()
        await user.click(screen.getByRole("button", { name: "Plan a budget" }))
        const window = screen.getByRole("dialog", { name: "Plan a budget" })
        for (const name of ["Builder", "Profit and loss", "Scenario"]) expect(screen.getByRole("tab", { name })).toBeTruthy()
        expect(window.textContent).toContain("Gold")
    })

    it("keeps what was typed after closing", async () => {
        const user = userEvent.setup()
        show()
        await user.click(screen.getByRole("button", { name: "Plan a budget" }))
        await screen.findByText("Budget (€)")
        await user.clear(budget())
        await user.type(budget(), "25000")
        await user.click(screen.getByRole("button", { name: "Close" }))
        expect(screen.queryByRole("dialog")).toBeNull()
        await user.click(screen.getByRole("button", { name: "Plan a budget" }))
        expect(budget().value).toBe("25000")
    })

    it("Add to quote puts the option's products and quantities in the list and closes", async () => {
        const user = userEvent.setup()
        show()
        await user.click(await buildOptions(user))
        expect(quote()).toEqual([[1, 3, 3.5], [2, 2, 5]])
        expect(screen.queryByRole("dialog")).toBeNull()
    })

    it("adds to lines already there, with any market mode on the premium", async () => {
        market.delta = 0.01
        const user = userEvent.setup()
        show()
        await user.click(await buildOptions(user))
        await user.click(screen.getByRole("button", { name: "Plan a budget" }))
        expect(screen.getByRole("dialog").textContent).toContain("market mode")
        await user.click(screen.getByRole("button", { name: "Add to quote: Balanced" }))
        expect(quote()).toEqual([[1, 6, 4.5], [2, 4, 6]])
    })

    it("adds nothing while the quote is on Buyback", async () => {
        const user = userEvent.setup()
        show()
        await user.click(screen.getByRole("button", { name: "Flip" }))
        const add = await buildOptions(user)
        await waitFor(() => expect(add).toHaveProperty("disabled", true))
        expect(screen.getByRole("dialog").textContent).toContain("Switch it to Price")
    })
})
