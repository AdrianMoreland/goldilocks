// @vitest-environment jsdom
// The four places preview v17 touches outside the Today page, each with the switch off and on.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { cleanup, render, screen, waitFor } from "@testing-library/react"
import { MemoryRouter, Route, Routes } from "react-router-dom"
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest"
import { capabilitiesFor, UserPreferencesSchema } from "@goldilocks/shared-types"
import { LoginForm1 } from "@/app/auth/sign-in/components/login-form-1"
import NotebookPage from "@/app/notebook/page"
import OrdersPage from "@/app/orders/page"
import SettingsPage from "@/app/settings/page"
import { preview } from "@/config/features"

const orders = vi.hoisted(() => ({ list: vi.fn(), get: vi.fn(), tasks: vi.fn(), handover: vi.fn() }))
const openNote = vi.hoisted(() => vi.fn(async () => {}))
const none = vi.hoisted(() => () => null)

vi.mock("@/contexts/auth-context", () => ({
    useAuth: () => ({ user: { id: "u1", role: "SALES" }, isAdmin: false, isAuthenticated: true, capabilities: capabilitiesFor({ branchRegion: "IE", admin: false }) }),
}))
vi.mock("@/api/permissions.api", () => ({ useMyPermissions: () => ({ can: () => false, isPending: false }) }))
vi.mock("@/api/orders.api", () => ({ useOrdersApi: () => orders }))
vi.mock("@/api/settings.api", () => ({
    useMyPreferences: () => ({ prefs: UserPreferencesSchema.parse({}), save: () => {} }),
    useSettingsApi: () => ({ sessions: async () => [] }),
}))
vi.mock("@/contexts/theme-preference-context", () => ({ useThemePreference: () => ({ preference: { source: "tweakcn", value: "" }, update: () => {} }) }))
vi.mock("@/contexts/docks-context", () => ({ useThemeEditorDock: () => ({ open: false, toggle: () => {} }) }))
vi.mock("@/hooks/use-theme", () => ({ useTheme: () => ({ theme: "light", setTheme: () => {} }) }))
vi.mock("@/components/layouts/base-layout", () => ({ BaseLayout: ({ children }: { children: React.ReactNode }) => children }))
vi.mock("@/app/crm/crm-shell", () => ({ CrossLinks: none, INVENTORY_LINK: {} }))
vi.mock("@/app/notebook/keep-on-top", () => ({ useKeepOnTop: () => ({ supported: false, floating: null }) }))
vi.mock("@/app/notebook/screen", () => ({
    useNotebookScreen: () => ({ view: "write", setView: () => {}, openNote, startNote: () => {} }),
    NotebookNotices: none,
    NotebookViewTabs: none,
    NotebookViews: none,
}))

beforeAll(() => {
    window.matchMedia ??= ((query: string) => ({ matches: false, media: query, addEventListener: () => {}, removeEventListener: () => {} })) as never
})
afterEach(() => {
    cleanup()
    preview.v17 = false
    window.history.pushState({}, "", "/")
    vi.clearAllMocks()
})

const show = (page: React.ReactNode, at = "/") =>
    render(
        <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
            <MemoryRouter initialEntries={[at]}>{page}</MemoryRouter>
        </QueryClientProvider>,
    )

describe.each([false, true])("preview v17 = %s", (on) => {
    it("opens the order named by ?order= only when on", async () => {
        preview.v17 = on
        orders.list.mockResolvedValue({ rows: [], counts: {}, openTasks: 0 })
        orders.handover.mockResolvedValue({ handover: null })
        orders.get.mockReturnValue(new Promise(() => {}))
        show(<OrdersPage />, "/orders?order=7")
        await waitFor(() => expect(orders.list).toHaveBeenCalled())
        if (on) await waitFor(() => expect(orders.get).toHaveBeenCalledWith(7))
        expect(screen.queryByRole("dialog") !== null).toBe(on)
        if (!on) expect(orders.get).not.toHaveBeenCalled()
    })

    it("offers Open on Today in Settings only when on", () => {
        preview.v17 = on
        show(<SettingsPage />)
        expect(screen.queryByRole("switch", { name: "Open on Today" }) !== null).toBe(on)
    })

    it("sends a signed-in person on as before, or through the home choice", async () => {
        preview.v17 = on
        show(
            <Routes>
                <Route path="/auth/sign-in" element={<LoginForm1 />} />
                <Route path="/" element={<p>home choice</p>} />
                <Route path="/dashboard" element={<p>pricing</p>} />
            </Routes>,
            "/auth/sign-in",
        )
        expect(await screen.findByText(on ? "home choice" : "pricing")).toBeInTheDocument()
    })

    it("opens the note named by ?note= only when on", () => {
        preview.v17 = on
        window.history.pushState({}, "", "/notebook?note=5")
        show(<NotebookPage />, "/notebook")
        if (on) expect(openNote).toHaveBeenCalledWith(5)
        else expect(openNote).not.toHaveBeenCalled()
    })
})
