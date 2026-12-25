// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react"
import type { ReactNode } from "react"
import { MemoryRouter } from "react-router-dom"
import { afterEach, describe, expect, it, vi } from "vitest"
import Page from "./page"

const state = vi.hoisted(() => ({ workbook: {} as Record<string, unknown> }))
const none = vi.hoisted(() => () => null)
const pass = vi.hoisted(() => ({ children }: { children: ReactNode }) => <>{children}</>)

vi.mock("@/hooks/use-pricing-workbook.hook.ts", () => ({ usePricingWorkbook: () => state.workbook }))
vi.mock("@/hooks/use-market-data.hook", () => ({ useRetryMetalSpot: () => ({}) }))
vi.mock("./components/table/data-table2.tsx", () => ({
    DataTable: ({ hasError }: { hasError: boolean }) => <div data-testid="table">{hasError ? "table error" : "table ok"}</div>,
}))
vi.mock("./components/section-cards.tsx", () => ({ SectionCards: () => <div data-testid="card" /> }))
vi.mock("./components/chart-area-interactive.tsx", () => ({ ChartAreaInteractive: none }))
vi.mock("@/components/layouts/base-layout", () => ({ BaseLayout: pass }))
vi.mock("@/contexts/docks-context", () => ({ useAssistantDock: () => ({ open: false }) }))
vi.mock("@/hooks/use-global-shortcuts.hook", () => ({ useGlobalShortcuts: () => {} }))
vi.mock("@/api/settings.api", () => ({ useMyPreferences: () => ({ prefs: {} }) }))
vi.mock("@/contexts/auth-context", () => ({ useAuth: () => ({ isAdmin: false }) }))
vi.mock("@/hooks/use-user-preference.hook", () => ({ useUserPreference: () => [true, () => {}] }))
vi.mock("./context/pricing-tools-context", () => ({ PricingToolsProvider: pass, usePricingTools: () => ({}) }))
vi.mock("./context/pricing-settings-context", () => ({ PricingSettingsProvider: pass }))
vi.mock("./context/spot-prices-context", () => ({ SpotPricesProvider: pass }))
vi.mock("./context/tool-spots-context", () => ({ ToolSpotsProvider: pass }))
vi.mock("./components/pricing-tools/pricing-tools-panel", () => ({ PricingToolsPanel: none }))
vi.mock("../knowledge/components/assistant-panel", () => ({ AssistantDock: none, AssistantToggle: none }))
vi.mock("@/api/permissions.api", () => ({ useMyPermissions: () => ({ can: () => false }) }))
vi.mock("@/components/notebook-button", () => ({ NotebookButton: none }))
vi.mock("./components/keyboard-shortcuts-hint", () => ({ KeyboardShortcutsHint: none }))
vi.mock("./components/quote-bar", () => ({ QuoteBar: none }))
vi.mock("./components/market-mode-banner", () => ({ MarketModeBanner: none }))

function show(over: Record<string, unknown>) {
    state.workbook = {
        products: [], historicSpot: [], prices: [], displayPrices: {}, spotOverrides: {},
        metalCards: ["GOLD", "SILVER", "PLATINUM", "PALLADIUM"].map((metal) => ({ metal })),
        loading: false, error: null, feedStatus: "live",
        ...over,
    }
    return render(<MemoryRouter><Page /></MemoryRouter>)
}

describe("dashboard loading and empty states", () => {
    afterEach(cleanup)

    it("shows placeholders for the cards and chart while the first load runs", () => {
        const { container } = show({ loading: true })
        expect(container.querySelectorAll("[data-card-skeleton]")).toHaveLength(4)
        expect(container.querySelector("[data-chart-skeleton]")).toBeTruthy()
        expect(screen.queryByTestId("card")).toBeNull()
    })

    it("says there are no spot prices once a load brought none", () => {
        show({})
        expect(screen.getByText(/No spot prices to show/)).toBeTruthy()
        expect(screen.getByText("No historic market data available")).toBeTruthy()
        expect(screen.getAllByTestId("card")).toHaveLength(4)
    })

    it("reports a failed load on the chart and the table", () => {
        show({ feedStatus: "offline" })
        expect(screen.getByText("Price history could not be loaded")).toBeTruthy()
        expect(screen.getByTestId("table").textContent).toBe("table error")
    })

    it("does not call an empty product list a failure when prices had loaded", () => {
        show({ feedStatus: "offline", prices: [{ metalType: "GOLD" }] })
        expect(screen.getByTestId("table").textContent).toBe("table ok")
    })
})
