// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { MemoryRouter, useLocation } from "react-router-dom"
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"
import { capabilitiesFor, type PermissionKey } from "@goldilocks/shared-types"
import { formatPrice } from "@/app/dashboard/utils/formatters"
import { preview } from "@/config/features"
import { feeProducts } from "@/lib/card-fee"
import { publishCardFee, usePricingRequest, type PricingRequest } from "@/lib/pricing-request"
import { CommandSearch } from "./command-search"

const state = vi.hoisted(() => ({
    admin: false,
    role: "SALES",
    region: "IE" as "IE" | "UK",
    held: [] as PermissionKey[],
    calls: [] as string[],
    post: vi.fn(),
    client: {},
}))

vi.mock("@/contexts/auth-context", () => ({
    useAuth: () => ({
        user: { id: "u1", role: state.role },
        isAdmin: state.admin,
        isManager: state.admin || state.role === "MANAGER",
        capabilities: capabilitiesFor({ branchRegion: state.region, admin: state.admin }),
    }),
}))
vi.mock("@/api/permissions.api", () => ({
    useMyPermissions: () => ({ can: (key: PermissionKey) => state.admin || state.held.includes(key) }),
}))
vi.mock("@/hooks/use-assistant-access.hook", () => ({ useAssistantAccess: () => ({ ask: true, modes: [] }) }))
vi.mock("@/api/api-client", () => ({ useApiClient: () => ({ post: state.post }) }))
vi.mock("@/api/market-data.api", () => ({
    useMarketDataApi: () => ({
        getMarketData: async () => {
            state.calls.push("market-data")
            return {
                snapshotAt: "2026-01-05T10:00:00Z",
                products: [{ id: 3, sku: "XAU-KRUG-1OZ", name: "Krugerrand 1oz", metalType: "GOLD", category: "COIN", weight: 31.1035, priceSell: 2345, priceBuy: 2101 }],
            }
        },
    }),
}))
vi.mock("@/hooks/use-knowledge.hook", () => ({
    useKnowledgeLibrary: () => {
        state.calls.push("knowledge")
        return { library: { searchIndex: [] } }
    },
}))

beforeAll(() => {
    window.matchMedia ??= ((query: string) => ({ matches: false, media: query, addEventListener: () => {}, removeEventListener: () => {} })) as never
    Element.prototype.scrollIntoView = () => {}
    globalThis.ResizeObserver ??= class {
        observe() {}
        unobserve() {}
        disconnect() {}
    }
})

const asked: PricingRequest[] = []
function Where() {
    usePricingRequest((request) => asked.push(request))
    return <p data-testid="where">{useLocation().pathname}</p>
}

const open = () =>
    render(
        <QueryClientProvider client={new QueryClient()}>
            <MemoryRouter initialEntries={["/news"]}>
                <CommandSearch open onOpenChange={() => {}} />
                <Where />
            </MemoryRouter>
        </QueryClientProvider>,
    )
const type = (text: string) => fireEvent.change(screen.getByRole("combobox"), { target: { value: text } })
const enter = () => fireEvent.keyDown(screen.getByRole("combobox"), { key: "Enter" })
const pause = () => new Promise((resolve) => setTimeout(resolve, 450))

const SALES: PermissionKey[] = ["page.dashboard", "page.knowledge", "page.news"]

beforeEach(() => {
    Object.assign(state, { admin: false, role: "SALES", region: "IE", held: [...SALES], calls: [] })
    state.post.mockReset().mockResolvedValue({ total: 1, rows: [{ id: 42, name: "Test Person Quill" }] })
    asked.length = 0
    localStorage.clear()
    sessionStorage.clear()
})
afterEach(() => {
    cleanup()
    preview.v20 = false
})

describe("search everything (preview.v20)", () => {
    it("off: only pages, and nothing extra is fetched", async () => {
        state.held = [...SALES, "page.customers"]
        open()
        expect(screen.getByRole("combobox").getAttribute("placeholder")).toBe("Search pages…")
        type("krugerrand")
        await pause()
        expect(screen.queryByText("Start a quote")).toBeNull()
        expect(screen.queryByText("Krugerrand 1oz")).toBeNull()
        expect(state.calls).toEqual([])
        expect(state.post).not.toHaveBeenCalled()
    })

    it("on: finds a product with the table's figures and opens Pricing at it with Enter", async () => {
        preview.v20 = true
        open()
        expect(screen.getByRole("combobox").getAttribute("placeholder")).toBe("Search everything…")
        type("1 oz krug")
        await screen.findByText("Price €2,345")
        expect(screen.getByText("Buyback €2,101")).toBeTruthy()
        enter()
        await waitFor(() => expect(screen.getByTestId("where").textContent).toBe("/dashboard"))
        expect(asked).toEqual([{ kind: "product", sku: "XAU-KRUG-1OZ", metalType: "GOLD" }])
    })

    it("on: shows the card price while the table has the fee on, and the plain one once it is off", async () => {
        preview.v20 = true
        const [card] = feeProducts([{ priceSell: 2345, priceSellVatExcl: 2345 }])
        const shown = `Price ${formatPrice(card!.priceSell)}`
        expect(shown).not.toBe("Price €2,345")

        publishCardFee(true)
        open()
        type("krugerrand")
        await screen.findByText(shown)
        expect(screen.getByText("Buyback €2,101")).toBeTruthy()
        cleanup()

        publishCardFee(false)
        open()
        type("krugerrand")
        await screen.findByText("Price €2,345")
    })

    it("on: shows no figures away from Pricing while that metal's spot is held", async () => {
        preview.v20 = true
        sessionStorage.setItem("dashboard:u1:spot-overrides", JSON.stringify({ GOLD: 2000 }))
        open()
        type("krugerrand")
        await screen.findByText("Spot held: open to see")
        expect(screen.queryByText("Price €2,345")).toBeNull()
    })

    it("on: Sales get no market mode and never search customers", async () => {
        preview.v20 = true
        open()
        expect(screen.getByText("Start a quote")).toBeTruthy()
        expect(screen.queryByText("Change the market mode")).toBeNull()
        type("quill")
        await pause()
        expect(screen.queryByText("Test Person Quill")).toBeNull()
        expect(state.post).not.toHaveBeenCalled()
    })

    it("on: a Manager may open the market mode", () => {
        preview.v20 = true
        state.role = "MANAGER"
        open()
        fireEvent.click(screen.getByText("Change the market mode"))
        expect(asked).toEqual([{ kind: "market-mode", button: false }])
    })

    it("on: with the cog gone (v10, v03, v15) a Manager is sent to the market mode button", () => {
        preview.v20 = preview.v10 = preview.v03 = preview.v15 = true
        state.role = "MANAGER"
        state.held = [...SALES, "page.dashboard"]
        open()
        fireEvent.click(screen.getByText("Change the market mode"))
        expect(asked).toEqual([{ kind: "market-mode", button: true }])
        preview.v10 = preview.v03 = preview.v15 = false
    })

    it("on: a UK branch without the workbook is offered no quote and no products", async () => {
        preview.v20 = true
        state.region = "UK"
        open()
        type("krugerrand")
        await pause()
        expect(screen.queryByText("Start a quote")).toBeNull()
        expect(state.calls).not.toContain("market-data")
    })

    it("on: finds a customer after two letters, opens them by number and remembers no name", async () => {
        preview.v20 = true
        state.admin = true
        open()
        type("q")
        await pause()
        expect(state.post).not.toHaveBeenCalled()
        type("quill")
        await screen.findByText("Test Person Quill")
        expect(state.post).toHaveBeenCalledTimes(1)
        expect(state.post.mock.calls[0]?.slice(0, 2)).toEqual(["/customers/search", { q: "quill", limit: 5 }])
        expect(state.post.mock.calls[0]?.[3]).toEqual({ quiet: true })
        fireEvent.click(screen.getByText("Test Person Quill"))
        await waitFor(() => expect(screen.getByTestId("where").textContent).toBe("/crm/customers/42"))
        expect(JSON.stringify({ ...localStorage, ...sessionStorage })).not.toMatch(/quill/i)
    })
})
