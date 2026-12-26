// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { MemoryRouter, Route, Routes, useNavigate } from "react-router-dom"
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"
import { capabilitiesFor, type PermissionKey } from "@goldilocks/shared-types"
import { preview } from "@/config/features"
import { AssistantSessionProvider } from "@/contexts/assistant-session-context"
import { DocksProvider } from "@/contexts/docks-context"
import { OPEN_SEARCH_EVENT } from "@/lib/command-search"
import { BaseLayout } from "./base-layout"
import { KnowledgeLayout } from "@/app/knowledge/components/knowledge-layout"

const state = vi.hoisted(() => ({ userId: "u1", admin: false, held: [] as PermissionKey[] }))
const none = vi.hoisted(() => () => null)

vi.mock("@/contexts/auth-context", () => ({
    useAuth: () => ({
        user: { id: state.userId },
        isAdmin: state.admin,
        capabilities: capabilitiesFor({ branchRegion: "IE", admin: state.admin }),
    }),
}))
vi.mock("@/api/permissions.api", () => ({
    useMyPermissions: () => ({ can: (key: PermissionKey) => state.admin || state.held.includes(key) }),
}))
vi.mock("@/api/ai.api", () => ({
    useAiApi: () => ({
        getStatus: async () => ({ enabled: true }),
        ask: async () => ({ status: "refused", answer: "The answer is here.", citations: [], toolsUsed: [], warnings: [], notes: [], questionId: null }),
        rate: async () => {},
    }),
}))
vi.mock("@/hooks/use-knowledge.hook", () => ({ useKnowledgeLibrary: () => ({ library: { bySlug: new Map() } }) }))
vi.mock("@/hooks/use-user-preference.hook", () => ({ useUserPreference: () => [true, () => {}] }))
vi.mock("@/hooks/use-sidebar-config", () => ({ useSidebarConfig: () => ({ config: { side: "left", variant: "sidebar", collapsible: "offcanvas" } }) }))
vi.mock("@/components/app-sidebar", () => ({ AppSidebar: none }))
vi.mock("@/components/site-footer", () => ({ SiteFooter: none }))
vi.mock("@/components/theme-customizer", () => ({ ThemeEditorDock: none }))
vi.mock("@/components/notification-bell", () => ({ NotificationBell: none }))
vi.mock("@/components/command-search", () => ({ CommandSearch: none, SearchTrigger: none }))

const ASK = "Ask the assistant (preview)"
const SEARCH = /^Search \(/

beforeAll(() => {
    window.matchMedia ??= ((query: string) => ({ matches: false, media: query, addEventListener: () => {}, removeEventListener: () => {} })) as never
    Element.prototype.scrollIntoView = () => {}
})

function Go({ to }: { to: string }) {
    const navigate = useNavigate()
    return <button onClick={() => navigate(to)}>go to {to}</button>
}

// Two different components, as two real pages are: moving between them mounts a new layout and a new panel.
function PageOne() {
    return <BaseLayout title="One" headerActions={() => <button>Own button</button>}><Go to="/two" /></BaseLayout>
}

function PageTwo() {
    return <BaseLayout title="Two"><Go to="/one" /></BaseLayout>
}

function app() {
    const client = new QueryClient()
    const tree = () => (
        <QueryClientProvider client={client}>
            <DocksProvider>
                <AssistantSessionProvider>
                    <MemoryRouter initialEntries={["/one"]}>
                        <Routes>
                            <Route path="/one" element={<PageOne />} />
                            <Route path="/two" element={<PageTwo />} />
                        </Routes>
                    </MemoryRouter>
                </AssistantSessionProvider>
            </DocksProvider>
        </QueryClientProvider>
    )
    const view = render(tree())
    return { rerender: () => view.rerender(tree()) }
}

async function askSomething() {
    fireEvent.click(screen.getByRole("button", { name: ASK }))
    fireEvent.click(screen.getByRole("button", { name: /Procedures/ }))
    const box = screen.getByPlaceholderText("Ask a question…")
    fireEvent.change(box, { target: { value: "How do we pay out?" } })
    fireEvent.click(screen.getByRole("button", { name: "Send" }))
    await screen.findByText("The answer is here.")
}

beforeEach(() => {
    state.userId = "u1"
    state.admin = false
    state.held = ["assistant.use", "assistant.draft", "page.notebook"]
})

afterEach(() => {
    cleanup()
    preview.v12 = false
})

describe("shared tools, preview.v12 off", () => {
    it("adds nothing to a page: only its own buttons, and no panel", () => {
        app()
        expect(screen.getByRole("button", { name: "Own button" })).toBeTruthy()
        expect(screen.queryByRole("button", { name: ASK })).toBeNull()
        expect(screen.queryByRole("button", { name: "Notebook" })).toBeNull()
        expect(screen.queryByRole("button", { name: SEARCH })).toBeNull()
        expect(screen.queryByRole("complementary", { name: "Assistant", hidden: true })).toBeNull()
        expect(document.querySelector('[data-slot="sidebar-inset"]')!.className).not.toContain("min-w-0")
        expect(document.querySelector("header")!.className).not.toContain("min-h-(--header-height)")
    })

    it("keeps the Knowledge Center's own button and panel, once each", () => {
        render(
            <QueryClientProvider client={new QueryClient()}>
                <DocksProvider>
                    <AssistantSessionProvider>
                        <MemoryRouter>
                            <KnowledgeLayout><p>library</p></KnowledgeLayout>
                        </MemoryRouter>
                    </AssistantSessionProvider>
                </DocksProvider>
            </QueryClientProvider>,
        )
        expect(screen.getAllByRole("button", { name: ASK })).toHaveLength(1)
        expect(screen.getAllByRole("button", { name: "Notebook" })).toHaveLength(1)
        expect(screen.queryByRole("button", { name: SEARCH })).toBeNull()
        expect(screen.getAllByRole("complementary", { name: "Assistant", hidden: true })).toHaveLength(1)
    })
})

describe("shared tools, preview.v12 on", () => {
    beforeEach(() => {
        preview.v12 = true
    })

    it("puts Search, the Assistant and the Notebook after the page's own buttons", () => {
        const opened = vi.fn()
        window.addEventListener(OPEN_SEARCH_EVENT, opened)
        app()
        const tools = screen.getByRole("group", { name: "Tools" })
        expect([...tools.querySelectorAll("button")].map((b) => b.getAttribute("aria-label")?.split(" (")[0])).toEqual(["Search", "Ask the assistant", "Notebook"])
        fireEvent.click(screen.getByRole("button", { name: SEARCH }))
        expect(opened).toHaveBeenCalled()
        window.removeEventListener(OPEN_SEARCH_EVENT, opened)
    })

    // Sizes are only real in a browser; these hold the rules that keep the panel and the buttons on screen.
    it("lets the page narrow beside the panel, and the header grow when its buttons do not fit", () => {
        app()
        expect(document.querySelector('[data-slot="sidebar-inset"]')!.className).toContain("min-w-0")
        expect(document.querySelector("header")!.className).toContain("min-h-(--header-height)")
    })

    it.each([
        ["Sales", false, ["assistant.use", "assistant.draft", "page.notebook"] as PermissionKey[]],
        ["Manager", false, ["assistant.use", "assistant.draft", "page.notebook", "analytics.market"] as PermissionKey[]],
        ["Admin", true, [] as PermissionKey[]],
    ])("shows the tools to %s", (_, admin, held) => {
        state.admin = admin
        state.held = held
        app()
        expect(screen.getByRole("button", { name: ASK })).toBeTruthy()
        expect(screen.getByRole("button", { name: "Notebook" })).toBeTruthy()
    })

    it("shows no assistant button or panel to someone without access", () => {
        state.held = ["page.notebook"]
        app()
        expect(screen.queryByRole("button", { name: ASK })).toBeNull()
        expect(screen.queryByRole("complementary", { name: "Assistant", hidden: true })).toBeNull()
        expect(screen.getByRole("button", { name: "Notebook" })).toBeTruthy()
    })

    it("keeps the conversation when the page changes", async () => {
        app()
        await askSomething()
        fireEvent.click(screen.getByRole("button", { name: "go to /two" }))
        expect(screen.getByRole("heading", { name: "Two" })).toBeTruthy()
        expect(screen.getByText("How do we pay out?")).toBeTruthy()
        expect(screen.getByText("The answer is here.")).toBeTruthy()
        expect(screen.getByRole("button", { name: ASK }).getAttribute("aria-pressed")).toBe("true")
        // A mode carried over was not just chosen: the new page does not take the cursor.
        expect(document.activeElement).not.toBe(screen.getByPlaceholderText("Ask a question…"))
    })

    it("drops the conversation and shuts the panel when someone else signs in", async () => {
        const { rerender } = app()
        await askSomething()
        state.userId = "u2"
        rerender()
        await waitFor(() => expect(screen.getByRole("button", { name: ASK }).getAttribute("aria-pressed")).toBe("false"))
        expect(screen.queryByText("How do we pay out?")).toBeNull()
    })
})
