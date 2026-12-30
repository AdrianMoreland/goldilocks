// @vitest-environment jsdom
import * as React from "react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { act, cleanup, render, screen } from "@testing-library/react"
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest"
import { TooltipProvider } from "@/components/ui/tooltip"
import { DocksProvider, useAssistantDock } from "@/contexts/docks-context"
import { askPricing } from "@/lib/pricing-request"
import { DataTable } from "./data-table2"

const tools = vi.hoisted(() => ({
    setActiveMetal: vi.fn(),
    setRowSelection: vi.fn(),
    setActiveTab: vi.fn(),
    openTools: vi.fn(),
    setMarketModeOpen: vi.fn(),
    focusTradeQuantity: vi.fn(),
    setTransactionType: vi.fn(),
    rowSelection: {},
    tableCopySource: { current: null },
    pendingTradeList: null,
    cardFee: false,
    setCardFee: vi.fn(),
}))

vi.mock("@/contexts/auth-context", () => ({ useAuth: () => ({ user: { id: "u1" }, isAdmin: false }) }))
vi.mock("@/api/permissions.api", () => ({ useMyPermissions: () => ({ can: () => true }) }))
vi.mock("@/hooks/use-media-query.hook", () => ({ useMediaQuery: () => false }))
vi.mock("./stock-flag", () => ({ StockFlag: () => null }))
vi.mock("../../context/pricing-tools-context", () => ({ useTradeStore: () => ({ items: [] }), usePricingTools: () => tools }))
vi.mock("../../context/spot-prices-context", () => ({ useSpotPrices: () => ({ overriddenMetals: [], displayPrices: {} }) }))

beforeAll(() => {
    Element.prototype.scrollIntoView = () => {}
})
afterEach(cleanup)

function OpenAssistant() {
    const { open, toggle } = useAssistantDock()
    const once = React.useRef(false)
    React.useEffect(() => {
        if (once.current) return
        once.current = true
        toggle()
    }, [toggle])
    return <p data-testid="assistant">{open ? "open" : "closed"}</p>
}

describe("what the search box asks Pricing for (preview.v20)", () => {
    it.each([
        ["quote", () => tools.focusTradeQuantity],
        ["market-mode", () => tools.openTools],
    ] as const)("%s closes the assistant first, as it sits in the tools' place", (kind, shows) => {
        render(
            <QueryClientProvider client={new QueryClient()}>
                <TooltipProvider>
                    <DocksProvider>
                        <OpenAssistant />
                        <DataTable data={[]} />
                    </DocksProvider>
                </TooltipProvider>
            </QueryClientProvider>,
        )
        expect(screen.getByTestId("assistant").textContent).toBe("open")
        act(() => askPricing({ kind }))
        expect(screen.getByTestId("assistant").textContent).toBe("closed")
        expect(shows()).toHaveBeenCalled()
    })
})

describe("the side a quote opens on", () => {
    it("is changed only when asked for", () => {
        vi.clearAllMocks()
        render(
            <QueryClientProvider client={new QueryClient()}>
                <TooltipProvider>
                    <DocksProvider>
                        <DataTable data={[]} />
                    </DocksProvider>
                </TooltipProvider>
            </QueryClientProvider>,
        )
        act(() => askPricing({ kind: "quote" }))
        expect(tools.setTransactionType).not.toHaveBeenCalled()
        act(() => askPricing({ kind: "quote", side: "selling" }))
        expect(tools.setTransactionType).toHaveBeenCalledWith("selling")
        expect(tools.focusTradeQuantity).toHaveBeenCalledTimes(2)
    })
})

describe("market mode once the cog is gone (preview.v10)", () => {
    it("opens the button at the top of Pricing, not the Settings tab", () => {
        vi.clearAllMocks()
        render(
            <QueryClientProvider client={new QueryClient()}>
                <TooltipProvider>
                    <DataTable data={[]} />
                </TooltipProvider>
            </QueryClientProvider>,
        )
        act(() => askPricing({ kind: "market-mode", button: true }))
        expect(tools.setMarketModeOpen).toHaveBeenCalledWith(true)
        expect(tools.setActiveTab).not.toHaveBeenCalled()
        expect(tools.openTools).not.toHaveBeenCalled()
    })
})
