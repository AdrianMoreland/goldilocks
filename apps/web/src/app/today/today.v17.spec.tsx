// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { cleanup, fireEvent, render, renderHook, screen, within } from "@testing-library/react"
import { MemoryRouter } from "react-router-dom"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { capabilitiesFor, DEFAULT_ROLE_PERMISSIONS, PERMISSION_KEYS, type OrderRow, type PermissionKey } from "@goldilocks/shared-types"
import { preview } from "@/config/features"
import { navGroupsFor } from "@/config/nav"
import { useHomePath } from "./home"
import Today from "./page"

const state = vi.hoisted(() => ({ region: "IE" as "IE" | "UK", admin: false, held: [] as PermissionKey[], todayFirst: false }))
const ask = vi.hoisted(() => ({ askPricing: vi.fn() }))
const notebook = vi.hoisted(() => ({ show: vi.fn(() => true) }))
const api = vi.hoisted(() => ({ today: vi.fn(), list: vi.fn(), handover: vi.fn(), getSpotStatus: vi.fn(), getMarketMode: vi.fn() }))

vi.mock("@/contexts/auth-context", () => ({
    useAuth: () => ({
        user: { id: "u1" },
        isAdmin: state.admin,
        isAuthenticated: true,
        isLoading: false,
        capabilities: capabilitiesFor({ branchRegion: state.region, admin: state.admin }),
    }),
}))
vi.mock("@/api/permissions.api", () => ({
    useMyPermissions: () => ({ can: (key: PermissionKey) => state.admin || state.held.includes(key), isPending: false }),
}))
vi.mock("@/api/notebook.api", () => ({ useNotebookApi: () => api }))
vi.mock("@/lib/open-notebook", () => ({ showNoteInNotebookWindow: notebook.show }))
vi.mock("@/lib/pricing-request", () => ask)
vi.mock("@/api/orders.api", () => ({ useOrdersApi: () => api }))
vi.mock("@/api/market-data.api", () => ({ useMarketDataApi: () => api }))
vi.mock("@/api/market-mode.api", () => ({ useMarketModeApi: () => api }))
vi.mock("@/hooks/use-user-preference.hook", () => ({ useUserPreference: () => [state.todayFirst, () => {}] }))
vi.mock("@/components/layouts/base-layout", () => ({ BaseLayout: ({ children }: { children: React.ReactNode }) => children }))

const row = (over: Partial<OrderRow>): OrderRow => ({
    id: 1, reference: "DU-G1", client: "Ready Customer", branchCode: "DU", metal: "GOLD", qty: 2, product: "1oz Krugerrand", date: "2026-12-01", amount: null,
    cpty: null, supplierInvoice: null, lifecycle: "MATCHED", source: "STOCK", queues: [], nextAction: { code: "COLLECT", label: "Collect", who: null, step: "COLLECTED" }, openTasks: 0, ...over,
})

const show = () =>
    render(
        <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
            <MemoryRouter><Today off={<p>Not found</p>} /></MemoryRouter>
        </QueryClientProvider>,
    )
const links = () => within(screen.getByRole("navigation", { name: "Start something" })).getAllByRole("link").map((a) => [a.textContent, a.getAttribute("href")])
const navUrls = () =>
    navGroupsFor({ isAdmin: false, can: () => true, capabilities: capabilitiesFor({ branchRegion: state.region, admin: false }) }).flatMap((g) => g.items.map((i) => i.url))
const home = () => renderHook(() => useHomePath()).result.current

beforeEach(() => {
    Object.assign(state, { region: "IE", admin: false, held: [...DEFAULT_ROLE_PERMISSIONS.SALES], todayFirst: false })
    api.list.mockResolvedValue({
        rows: [row({}), row({ id: 2, client: "Unordered Customer", lifecycle: "PAID", nextAction: { code: "ORDER", label: "Order from the supplier", who: "manager", step: "ORDERED" } })],
        counts: {}, openTasks: 0,
    })
    const task = (id: number, text: string, dueAt: string | null) => ({ id, noteId: id + 40, text, dueAt, done: false, noteType: "task", contactName: null })
    api.today.mockResolvedValue({
        tasks: [task(1, "Ring about the old order", "2020-01-02T10:00:00.000Z"), task(2, "Order pouches", null), task(3, "Much later job", "2099-01-02T10:00:00.000Z")],
        collections: [], waitingQuotes: [],
    })
    api.handover.mockResolvedValue({ handover: { note: "Safe key is with the manager", by: "A Person", createdAt: "2026-12-24T17:00:00.000Z" } })
    api.getSpotStatus.mockResolvedValue({ snapshotAt: new Date().toISOString(), lastFetchAt: new Date().toISOString(), autoRefreshPaused: false })
    api.getMarketMode.mockResolvedValue({ weekend: true, volatile: false, shortage: false, updatedBy: null, updatedAt: null })
})
afterEach(() => {
    cleanup()
    preview.v17 = false
    vi.clearAllMocks()
})

describe("Today with preview v17 off", () => {
    it("does not exist, is not offered and is nobody's first page", () => {
        state.todayFirst = true
        show()
        expect(screen.getByText("Not found")).toBeInTheDocument()
        expect(navUrls()).not.toContain("/today")
        expect(home()).toBe("/dashboard")
        expect(api.list).not.toHaveBeenCalled()
        expect(api.today).not.toHaveBeenCalled()
    })
})

describe("Today with preview v17 on", () => {
    beforeEach(() => {
        preview.v17 = true
    })

    it("is the first page only once chosen, and never for a UK branch", () => {
        expect(navUrls()).toContain("/today")
        expect(home()).toBe("/dashboard")
        state.todayFirst = true
        expect(home()).toBe("/today")
        state.region = "UK"
        expect(home()).toBe("/knowledge")
        expect(navUrls()).not.toContain("/today")
    })

    it("gives Sales the buttons and the status line, and asks nothing about orders", async () => {
        show()
        expect(links().map(([, to]) => to)).toEqual(["/dashboard", "/dashboard", "/knowledge"])
        expect(await screen.findByText("Market mode: Weekend")).toBeInTheDocument()
        expect(screen.getByText(/^Prices are up to date/)).toBeInTheDocument()
        expect(screen.queryByText(/Ready to collect/)).not.toBeInTheDocument()
        expect(api.list).not.toHaveBeenCalled()
        expect(api.handover).not.toHaveBeenCalled()
    })

    it("opens Pricing on Buyback for buying something in, and leaves the side alone otherwise", () => {
        show()
        fireEvent.click(screen.getByRole("link", { name: /New quote/ }))
        expect(ask.askPricing).not.toHaveBeenCalled()
        fireEvent.click(screen.getByRole("link", { name: /Buy something in/ }), { ctrlKey: true })
        fireEvent.click(screen.getByRole("link", { name: /Buy something in/ }), { altKey: true })
        expect(ask.askPricing).not.toHaveBeenCalled()
        fireEvent.click(screen.getByRole("link", { name: /Buy something in/ }))
        expect(ask.askPricing).toHaveBeenCalledExactlyOnceWith({ kind: "quote", side: "selling" })
    })

    it("gives a manager without Orders no order lists", () => {
        state.held = [...DEFAULT_ROLE_PERMISSIONS.MANAGER]
        show()
        expect(links()).toHaveLength(3)
        expect(api.list).not.toHaveBeenCalled()
    })

    it("gives an admin four buttons and lines that open the order", async () => {
        state.admin = true
        state.held = [...PERMISSION_KEYS]
        show()
        expect(links().map(([, to]) => to)).toEqual(["/dashboard", "/dashboard", "/crm/customers", "/assistant"])
        expect((await screen.findByText("Ready Customer")).closest("a")).toHaveAttribute("href", "/orders?order=1")
        expect(screen.getByText("Unordered Customer").closest("a")).toHaveAttribute("href", "/orders?order=2")
        expect(await screen.findByText("Safe key is with the manager")).toBeInTheDocument()
    })

    it("lists this person's due to-dos only with the Notebook, and a line opens its note", async () => {
        show()
        expect(screen.queryByText(/callbacks and to-dos/)).not.toBeInTheDocument()
        expect(api.today).not.toHaveBeenCalled()
        cleanup()

        state.held = [...DEFAULT_ROLE_PERMISSIONS.SALES, "page.notebook"]
        show()
        expect(await screen.findByText("Your callbacks and to-dos (2)")).toBeInTheDocument()
        expect(screen.queryByText("Much later job")).not.toBeInTheDocument()
        expect(screen.queryByRole("checkbox")).not.toBeInTheDocument()
        fireEvent.click(screen.getByText("Order pouches"))
        expect(notebook.show).toHaveBeenCalledWith(42)
    })

    it("keeps the other blocks when one fails", async () => {
        state.admin = true
        api.list.mockRejectedValue(new Error("down"))
        api.today.mockRejectedValue(new Error("down"))
        api.getMarketMode.mockRejectedValue(new Error("down"))
        show()
        expect(await screen.findByText(/This does not mean nothing is waiting/)).toBeInTheDocument()
        expect(await screen.findByText("Safe key is with the manager")).toBeInTheDocument()
        expect(await screen.findByText("Market mode could not be loaded")).toBeInTheDocument()
        expect(await screen.findByText("Your to-dos could not be loaded.")).toBeInTheDocument()
        expect(screen.getByText(/^Prices are up to date/)).toBeInTheDocument()
    })
})
