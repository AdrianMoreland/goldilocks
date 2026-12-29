// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { TooltipProvider } from "@/components/ui/tooltip"
import { preview } from "@/config/features"
import { TradeTab } from "./trade-tab"

const trade = vi.hoisted(() => ({ current: {} as Record<string, unknown> }))

vi.mock("@/hooks/use-trade-tools.hook", () => ({ MELT_CATEGORY_OPTIONS: [], useTradeTools: () => trade.current }))
vi.mock("../../context/pricing-tools-context", () => ({
    TRADE_FIRST_QTY_ID: "trade-first-qty",
    usePricingTools: () => ({ activeMetal: "GOLD", selectedProductIds: [], cardFee: false, tableCopySource: { current: null } }),
}))
vi.mock("../../context/spot-prices-context", () => ({ useSpotPrices: () => ({ displayPrices: {} }) }))
vi.mock("@/api/market-data.api", () => ({ useMarketDataApi: () => ({ recalculate: vi.fn() }) }))
vi.mock("@/api/permissions.api", () => ({ useMyPermissions: () => ({ can: () => true }) }))
vi.mock("@/api/settings.api", () => ({ useMyPreferences: () => ({ prefs: {} }) }))
vi.mock("@/hooks/use-user-preference.hook", () => ({ useUserPreference: (_key: string, initial: unknown) => [initial, vi.fn()] }))
vi.mock("./tool-spot-editor", () => ({ ToolSpotEditor: () => <input aria-label="Gold spot price" /> }))
vi.mock("./stale-spot-guard", () => ({ useStaleSpotGuard: () => ({ guard: (go: () => void) => go(), dialog: null }) }))
vi.mock("./product-picker", () => ({ ProductPicker: () => <button type="button">Gold product</button> }))
vi.mock("./customer-actions", () => ({ CustomerActions: () => <button type="button">Send to customer</button> }))

const product = { id: 1, name: "1oz Gold Bar", metalType: "GOLD", sku: "GOLD-1OZ-BAR", weight: 31.1035 }
const line = { productId: 1, product: product.name, sku: product.sku, weight: 31.1035, quantity: 2, percent: 3.5, unitPrice: 2070, lineTotal: 4140 }
const updateItemPercent = vi.fn()

beforeEach(() => {
    window.matchMedia = () => ({ matches: false }) as MediaQueryList
    trade.current = {
        transactionType: "buying",
        subTab: "products",
        bootstrap: {},
        items: [{ id: 1, metal: "GOLD", productId: 1, quantity: 2, percent: 3.5, product }],
        products: [product],
        productsByMetal: { GOLD: [product], SILVER: [], PLATINUM: [], PALLADIUM: [] },
        listMetals: ["GOLD"],
        tradeLists: [],
        detachedSpots: [],
        spots: { GOLD: 2000 },
        cartResult: { metalType: "GOLD", transactionType: "buying", spot: 2000, spots: [{ metalType: "GOLD", spot: 2000 }], lines: [line], totalWeight: 62.207, averagePerGram: 66.55, totalPrice: 4140 },
        cartsByMetal: {},
        updateItemPercent,
    }
})
afterEach(() => {
    preview.v10 = false
    cleanup()
    updateItemPercent.mockClear()
})

const show = () =>
    render(
        <TooltipProvider>
            <TradeTab />
        </TooltipProvider>,
    )
const total = () => screen.getByText("Total price to customer").parentElement!.textContent

describe("switch off: the Trade tool as before", () => {
    it("shows the spot, premium, weights and results without asking", () => {
        show()
        expect(screen.getByLabelText("Gold spot price")).toBeTruthy()
        expect(screen.getByLabelText("Premium % for 1oz Gold Bar")).toBeTruthy()
        expect(screen.getByText("RESULTS")).toBeTruthy()
        expect(screen.getByText("Avg €/g")).toBeTruthy()
        expect(screen.getByText("Total weight")).toBeTruthy()
        expect(screen.queryByRole("button", { name: "Adjust" })).toBeNull()
        expect(total()).toContain("4,140")
    })
})

describe("switch on: the Quote panel", () => {
    beforeEach(() => {
        preview.v10 = true
    })

    it("shows items, the total and the button, and keeps the rest closed", () => {
        show()
        expect(screen.getByRole("button", { name: "Gold product" })).toBeTruthy()
        expect(screen.getByRole("button", { name: "Send to customer" })).toBeTruthy()
        expect(total()).toContain("4,140")
        expect(screen.queryByLabelText("Gold spot price")).toBeNull()
        expect(screen.queryByLabelText("Premium % for 1oz Gold Bar")).toBeNull()
        expect(screen.queryByText("Avg €/g")).toBeNull()
        expect(screen.queryByText("Total weight")).toBeNull()
        expect(screen.queryByText(/Your own spot/)).toBeNull()
    })

    it("opens Adjust with the spot, each line's premium and the weights", () => {
        show()
        fireEvent.click(screen.getByRole("button", { name: "Adjust" }))
        expect(screen.getByLabelText("Gold spot price")).toBeTruthy()
        expect(screen.getByText("Avg €/g")).toBeTruthy()
        expect(screen.getByText("Total weight")).toBeTruthy()
        const percent = screen.getByLabelText("Premium % for 1oz Gold Bar")
        fireEvent.change(percent, { target: { value: "4" } })
        fireEvent.blur(percent)
        expect(updateItemPercent).toHaveBeenCalledWith(1, 4)
    })

    it("says so while closed when the quote is at a typed spot", () => {
        trade.current = { ...trade.current, detachedSpots: ["GOLD"], spots: { GOLD: 1990 } }
        show()
        expect(screen.getByText(/Your own spot: Gold/).textContent).toContain("1,990")
    })
})
