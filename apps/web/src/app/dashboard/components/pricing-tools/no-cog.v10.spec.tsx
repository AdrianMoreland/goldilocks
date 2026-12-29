// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { PermissionKey } from "@goldilocks/shared-types"
import { preview, type PreviewCard } from "@/config/features"
import { PricingToolsPanel } from "./pricing-tools-panel"

const who = vi.hoisted(() => ({ admin: false, manager: false, held: [] as string[], tab: "trade" }))

vi.mock("@/contexts/auth-context", () => ({
    useAuth: () => ({ isAdmin: who.admin, isManager: who.admin || who.manager, capabilities: { pricingWorkbook: true, assistant: true } }),
}))
vi.mock("@/api/permissions.api", () => ({ useMyPermissions: () => ({ can: (key: PermissionKey) => who.admin || who.held.includes(key) }) }))
vi.mock("@/contexts/docks-context", () => ({ useAssistantDock: () => ({ open: false }) }))
vi.mock("@/hooks/use-media-query.hook", () => ({ useMediaQuery: () => false }))
vi.mock("@/lib/notebook-channel", () => ({ serveNotebook: () => () => {} }))
vi.mock("./trade-tab", () => ({ TradeTab: () => <div>trade body</div> }))
vi.mock("./product-tab", () => ({ ProductTab: () => <div>product body</div> }))
vi.mock("./portfolio-tab", () => ({ PortfolioTab: () => null }))
vi.mock("./calculators-tab", () => ({ CalculatorsTab: () => <div>calculators body</div> }))
vi.mock("./settings-tab", () => ({ SettingsTab: () => <div>settings body</div> }))
vi.mock("./plan-budget-window", () => ({ PlanBudgetWindow: () => null }))
vi.mock("../../context/pricing-tools-context", () => ({
    SIDE_PANEL_WIDTH: 384,
    usePricingTools: () => ({
        open: true,
        activeTab: who.tab,
        activeMetal: "GOLD",
        selectedProduct: null,
        setActiveTab: vi.fn(),
        toggleOpen: vi.fn(),
        tradeListRef: { current: null },
        openTradeList: vi.fn(),
    }),
}))

const NEW_HOMES: PreviewCard[] = ["v03", "v04", "v15"]
const on = (...cards: PreviewCard[]) => cards.forEach((card) => (preview[card] = true))
const as = (role: "sales" | "manager" | "admin") => {
    who.admin = role === "admin"
    who.manager = role === "manager"
    who.held = ["page.dashboard"]
}
const show = () => render(<PricingToolsPanel />)
const tabs = () => screen.getAllByRole("tab").map((tab) => tab.textContent)
const cog = () => screen.queryByRole("button", { name: "Settings" })

beforeEach(() => {
    who.tab = "trade"
    as("manager")
})
afterEach(() => {
    cleanup()
    preview.v10 = preview.v03 = preview.v04 = preview.v13 = preview.v15 = false
})

describe("switch off (preview.v10)", () => {
    it.each(["sales", "manager", "admin"] as const)("%s keeps every tab and the cog, new homes or not", (role) => {
        as(role)
        on(...NEW_HOMES)
        show()
        expect(tabs()).toEqual(["Product", "Trade", "Portfolio", "Calculators"])
        expect(cog()).toBeTruthy()
    })
})

describe("switch on", () => {
    beforeEach(() => on("v10"))

    it("keeps both while their new homes are off", () => {
        show()
        expect(tabs()).toEqual(["Quote", "Calculators"])
        expect(cog()).toBeTruthy()
    })

    it.each(["manager", "admin"] as const)("leaves a %s the Quote alone once the new homes are on", (role) => {
        as(role)
        on(...NEW_HOMES)
        show()
        expect(tabs()).toEqual(["Quote"])
        expect(cog()).toBeNull()
        expect(screen.queryByText("calculators body")).toBeNull()
    })

    it("takes each away with its own home only", () => {
        on("v04")
        show()
        expect(tabs()).toEqual(["Quote"])
        expect(cog()).toBeTruthy()
        cleanup()
        preview.v04 = false
        on("v03", "v15")
        show()
        expect(tabs()).toEqual(["Quote", "Calculators"])
        expect(cog()).toBeNull()
    })

    it("keeps the cog for Sales, who cannot open Manage's percentages", () => {
        as("sales")
        on(...NEW_HOMES)
        show()
        expect(tabs()).toEqual(["Quote"])
        expect(cog()).toBeTruthy()
    })

    describe.each([false, true])("preview v13 = %s, with the Notebook", (v13) => {
        beforeEach(() => {
            preview.v13 = v13
        })

        it.each(["manager", "admin"] as const)("takes the cog from a %s: the Notebook setting is in Settings", (role) => {
            as(role)
            who.held = ["page.dashboard", "page.notebook"]
            on(...NEW_HOMES)
            show()
            expect(cog()).toBeNull()
        })

        it("keeps the cog for Sales", () => {
            as("sales")
            who.held = ["page.dashboard", "page.notebook"]
            on(...NEW_HOMES)
            show()
            expect(cog()).toBeTruthy()
        })

        it("keeps the cog while its modes have no new home", () => {
            who.held = ["page.dashboard", "page.notebook"]
            show()
            expect(cog()).toBeTruthy()
        })
    })

    it("shows the Quote if the open tab has just been taken away", () => {
        who.tab = "settings"
        on(...NEW_HOMES)
        show()
        expect(screen.getByText("trade body")).toBeTruthy()
        expect(screen.queryByText("settings body")).toBeNull()
    })
})
