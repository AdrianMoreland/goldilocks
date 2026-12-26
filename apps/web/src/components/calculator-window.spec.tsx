// @vitest-environment jsdom
import { DEFAULT_ROLE_PERMISSIONS, GRAMS_PER_TROY_OUNCE } from "@goldilocks/shared-types"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { cleanup, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react"
import type { ReactNode } from "react"
import { MemoryRouter } from "react-router-dom"
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"
import { SpotPricesProvider } from "@/app/dashboard/context/spot-prices-context"
import { ToolSpotsProvider } from "@/app/dashboard/context/tool-spots-context"
import { CommandSearch } from "@/components/command-search"
import { BaseLayout } from "@/components/layouts/base-layout"
import { SharedTools } from "@/components/shared-tools"
import { preview } from "@/config/features"
import { OPEN_CALCULATOR_EVENT } from "@/lib/calculator-window"
import { useMeltCalculator } from "@/hooks/use-melt-calculator.hook"

const calculateMelt = vi.fn()
let workbook = true
let permissions: string[] = []

vi.mock("@/contexts/auth-context", () => ({
    useAuth: () => ({ user: { id: "u1", admin: false }, isAdmin: false, capabilities: { pricingWorkbook: workbook, sidebar: false } }),
}))
vi.mock("@/api/permissions.api", () => ({
    useMyPermissions: () => ({ can: (key: string) => permissions.includes(key) }),
}))
vi.mock("@/api/trade.api", () => ({ useTradeApi: () => ({ calculateMelt }) }))
const LIVE = 2000
vi.mock("@/hooks/use-market-data.hook", () => ({
    useMarketData: () => ({ spotPrices: [{ metalType: "GOLD", priceEur: LIVE }, { metalType: "SILVER", priceEur: 30 }], loading: false }),
}))
// The page frame around the header tools, reduced to the header's buttons.
vi.mock("@/components/site-header", () => ({ SiteHeader: ({ actions }: { actions?: ReactNode }) => <header>{actions}</header> }))
vi.mock("@/components/app-sidebar", () => ({ AppSidebar: () => null }))
vi.mock("@/components/site-footer", () => ({ SiteFooter: () => null }))
vi.mock("@/components/theme-customizer", () => ({ ThemeEditorDock: () => null }))
vi.mock("@/contexts/docks-context", () => ({ useThemeEditorDock: () => ({ open: false, close: () => {} }) }))
vi.mock("@/hooks/use-sidebar-config", () => ({ useSidebarConfig: () => ({ config: { side: "left", variant: "sidebar", collapsible: "icon" } }) }))
vi.mock("@/app/knowledge/components/assistant-panel", () => ({ AssistantToggle: () => null, AssistantDock: () => null }))
vi.mock("@/components/notebook-button", () => ({ NotebookButton: () => null }))

beforeAll(() => {
    // cmdk needs both; jsdom has neither.
    vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} })
    Element.prototype.scrollIntoView = () => {}
    vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
})
beforeEach(() => {
    localStorage.clear()
    sessionStorage.clear()
    workbook = true
    permissions = ["page.dashboard"]
    calculateMelt.mockReset().mockResolvedValue({
        category: "24ct", metal: "GOLD", spot: 2000, spotPerGram: 64.3, meltFactor: 1, purity: 0.999, weight: 31.1035, meltValue: 1900,
    })
})
afterEach(() => {
    preview.v04 = false
    preview.v12 = false
    cleanup()
})

function page(paletteOpen = false) {
    const client = new QueryClient()
    return render(
        <QueryClientProvider client={client}>
            <MemoryRouter>
                <SharedTools />
                <CommandSearch open={paletteOpen} onOpenChange={() => {}} />
            </MemoryRouter>
        </QueryClientProvider>,
    )
}
const openFromHeader = () => fireEvent.click(screen.getByRole("button", { name: "Calculators" }))
const choose = (name: string) => fireEvent.mouseDown(screen.getByRole("tab", { name }))

describe("switch off", () => {
    it("has no header button and nothing in Ctrl+K", () => {
        page(true)
        expect(screen.queryByRole("button", { name: "Calculators" })).toBeNull()
        expect(screen.queryByText("Open Calculators")).toBeNull()
        expect(screen.queryByText("Windows")).toBeNull()
    })
})

describe("switch on", () => {
    beforeEach(() => {
        preview.v04 = true
    })

    it("opens from the header and works out VAT", () => {
        page()
        openFromHeader()
        choose("VAT")
        fireEvent.change(screen.getAllByRole("spinbutton")[0]!, { target: { value: "100" } })
        expect(screen.getByText("€123.00")).toBeTruthy()
    })

    it("opens from Ctrl+K", () => {
        page(true)
        fireEvent.click(screen.getByText("Open Calculators"))
        expect(screen.getByRole("tab", { name: "Percentage" })).toBeTruthy()
    })

    it("remembers the calculator used last", () => {
        page()
        openFromHeader()
        choose("Weight")
        fireEvent.click(screen.getByRole("button", { name: "Close" }))
        openFromHeader()
        expect(screen.getByRole("tab", { name: "Weight" }).getAttribute("aria-selected")).toBe("true")
    })

    it("quotes melt from the live card spot, the same as the Trade tool", async () => {
        const prices = { GOLD: LIVE, SILVER: 30, PLATINUM: 0, PALLADIUM: 0 }
        const spots = { displayPrices: prices, marketPrices: prices, overriddenMetals: [], setSpot: () => {}, clearSpot: () => {}, freshness: {} as never, snapshotAt: null }
        const client = new QueryClient()
        const trade = renderHook(() => useMeltCalculator(true), {
            wrapper: ({ children }) => (
                <QueryClientProvider client={client}>
                    <SpotPricesProvider value={spots}>
                        <ToolSpotsProvider>{children}</ToolSpotsProvider>
                    </SpotPricesProvider>
                </QueryClientProvider>
            ),
        })
        await waitFor(() => expect(calculateMelt).toHaveBeenCalledTimes(1))
        trade.unmount()

        page()
        openFromHeader()
        choose("Melt")
        await waitFor(() => expect(calculateMelt).toHaveBeenCalledTimes(2))
        expect(calculateMelt.mock.calls[1]).toEqual(calculateMelt.mock.calls[0])
        expect(calculateMelt.mock.calls[1]![0]).toEqual({ category: "24ct", weight: GRAMS_PER_TROY_OUNCE, customSpot: LIVE })
        await waitFor(() => expect(screen.getByText("€2,000/oz")).toBeTruthy())
    })

    it("quotes melt from the frozen card", async () => {
        sessionStorage.setItem("dashboard:u1:spot-overrides", JSON.stringify({ GOLD: 2100 }))
        page()
        openFromHeader()
        choose("Melt")
        await waitFor(() => expect(calculateMelt).toHaveBeenCalledWith({ category: "24ct", weight: GRAMS_PER_TROY_OUNCE, customSpot: 2100 }))
        expect(screen.getByText(/card frozen/)).toBeTruthy()
    })

    it("shows no figure from the last weight while the new one is asked", async () => {
        page()
        openFromHeader()
        choose("Melt")
        await waitFor(() => expect(screen.getByText("€1,900")).toBeTruthy())
        calculateMelt.mockReturnValue(new Promise(() => {}))
        fireEvent.change(screen.getByRole("spinbutton", { name: "Weight in grams" }), { target: { value: "50" } })
        expect(screen.queryByText("€1,900")).toBeNull()
        await waitFor(() => expect(calculateMelt).toHaveBeenCalledWith({ category: "24ct", weight: 50, customSpot: LIVE }))
        expect(screen.queryByText("€1,900")).toBeNull()
    })

    it.each(["SALES", "MANAGER", "ADMIN"] as const)("offers all five to %s with the workbook", (role) => {
        permissions = [...DEFAULT_ROLE_PERMISSIONS[role]]
        page()
        openFromHeader()
        expect(screen.getAllByRole("tab")).toHaveLength(5)
    })

    it.each([
        ["a branch without the workbook", false, ["page.dashboard"]],
        ["a role without the pricing page", true, []],
    ])("offers no calculators to %s", (_who, hasWorkbook, held) => {
        workbook = hasWorkbook
        permissions = held
        page(true)
        expect(screen.queryByRole("button", { name: "Calculators" })).toBeNull()
        expect(screen.queryByText("Open Calculators")).toBeNull()
        fireEvent(window, new Event(OPEN_CALCULATOR_EVENT))
        expect(screen.queryByRole("tab", { name: "Percentage" })).toBeNull()
    })

    it("has a header button only where the shared tools are (preview.v12)", () => {
        const client = new QueryClient()
        const layout = () => (
            <QueryClientProvider client={client}>
                <MemoryRouter>
                    <BaseLayout title="Orders">
                        <p>page</p>
                    </BaseLayout>
                </MemoryRouter>
            </QueryClientProvider>
        )
        const view = render(layout())
        expect(screen.queryByRole("button", { name: "Calculators" })).toBeNull()
        preview.v12 = true
        view.rerender(layout())
        expect(screen.getByRole("button", { name: "Calculators" })).toBeTruthy()
    })
})
