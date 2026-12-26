// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { MemoryRouter, Route, Routes, useNavigate } from "react-router-dom"
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"
import { capabilitiesFor, type PermissionKey } from "@goldilocks/shared-types"
import { notebookPanel } from "@/app/notebook/panel-store"
import { preview } from "@/config/features"
import { DocksProvider } from "@/contexts/docks-context"
import { useNotebookPlace } from "@/lib/notebook-place"
import { openNotebook } from "@/lib/open-notebook"
import { BaseLayout } from "./layouts/base-layout"
import { NotebookButton } from "./notebook-button"

const state = vi.hoisted(() => ({ admin: false, held: [] as PermissionKey[], saved: [] as string[], offline: false }))
const none = vi.hoisted(() => () => null)

vi.mock("@/contexts/auth-context", () => ({
    useAuth: () => ({
        user: { id: "u1" },
        isAdmin: state.admin,
        capabilities: capabilitiesFor({ branchRegion: "IE", admin: state.admin }),
    }),
}))
vi.mock("@/api/permissions.api", () => ({
    useMyPermissions: () => ({ can: (key: PermissionKey) => state.admin || state.held.includes(key) }),
}))
vi.mock("@/api/notebook.api", () => {
    const note = (text: string) => ({
        id: 7, text, type: "note", status: "open", corrections: {}, tasks: [], quotes: [], orders: [],
        contact: null, customer: null, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
    })
    const write = async (text: string) => {
        if (state.offline) throw new Error("offline")
        state.saved.push(text)
        return note(text)
    }
    const api = {
        create: (body: { text: string }) => write(body.text),
        update: (_: number, body: { text: string }) => write(body.text),
    }
    return { useNotebookApi: () => api }
})
vi.mock("@/hooks/use-market-data.hook", () => ({ useMarketData: () => ({ products: [], spotPrices: [], error: null }) }))
vi.mock("@/app/notebook/note-card", () => ({ NoteCard: none }))
vi.mock("@/app/notebook/use-close-paid", () => ({ useClosePaid: () => {} }))
vi.mock("@/hooks/use-sidebar-config", () => ({ useSidebarConfig: () => ({ config: { side: "left", variant: "sidebar", collapsible: "offcanvas" } }) }))
vi.mock("@/components/app-sidebar", () => ({ AppSidebar: none }))
vi.mock("@/components/site-header", () => ({ SiteHeader: ({ actions }: { actions?: React.ReactNode }) => <header>{actions}</header> }))
vi.mock("@/components/site-footer", () => ({ SiteFooter: none }))
vi.mock("@/components/theme-customizer", () => ({ ThemeEditorDock: none }))

const opened = vi.fn()

beforeAll(() => {
    window.matchMedia ??= ((query: string) => ({ matches: false, media: query, addEventListener: () => {}, removeEventListener: () => {} })) as never
})

function Go({ to }: { to: string }) {
    const navigate = useNavigate()
    return <button onClick={() => navigate(to)}>go to {to}</button>
}

const Page = ({ to }: { to: string }) => (
    <BaseLayout headerActions={() => <NotebookButton />}>
        <Go to={to} />
    </BaseLayout>
)
const PageOne = () => <Page to="/two" />
const PageTwo = () => <Page to="/one" />

const app = () =>
    render(
        <QueryClientProvider client={new QueryClient()}>
            <DocksProvider>
                <MemoryRouter initialEntries={["/one"]}>
                    <Routes>
                        <Route path="/one" element={<PageOne />} />
                        <Route path="/two" element={<PageTwo />} />
                    </Routes>
                </MemoryRouter>
            </DocksProvider>
        </QueryClientProvider>,
    )

const press = () => fireEvent.click(screen.getByRole("button", { name: "Notebook" }))
const panel = () => screen.queryByRole("complementary", { name: "Notebook", hidden: true })
const note = () => screen.findByRole("textbox", { name: "Note" }) as Promise<HTMLTextAreaElement>
const choose = (place: string) => localStorage.setItem("dashboard:u1:notebook-place", JSON.stringify(place))

/** A window as `window.open` hands it back: blank until it is given an address. */
const fakeWindow = () => {
    const view = { location: { href: "about:blank", replace: vi.fn() }, focus: vi.fn(), close: vi.fn() }
    opened.mockReturnValue(view)
    return view
}

beforeEach(() => {
    localStorage.clear()
    state.admin = false
    state.held = ["page.notebook"]
    state.saved = []
    state.offline = false
    vi.stubGlobal("open", opened)
    fakeWindow()
})

afterEach(() => {
    cleanup()
    act(() => notebookPanel.drop())
    opened.mockReset()
    vi.unstubAllGlobals()
})

describe("Notebook beside the page, preview.v13 off", () => {
    it("opens the window, also with the choice stored", () => {
        choose("beside")
        app()
        press()
        expect(opened).toHaveBeenCalledWith("", "goldilocks-notebook", expect.any(String))
        expect(panel()).toBeNull()
    })
})

describe("Notebook beside the page, preview.v13 on", () => {
    beforeAll(() => {
        preview.v13 = true
    })
    afterAll(() => {
        preview.v13 = false
    })

    it("keeps the window unless the person chose beside", () => {
        app()
        press()
        expect(opened).toHaveBeenCalled()
        expect(panel()).toBeNull()
    })

    it.each([
        ["Sales", false, ["page.notebook"] as PermissionKey[]],
        ["Manager", false, ["page.notebook", "analytics.market"] as PermissionKey[]],
        ["Admin", true, [] as PermissionKey[]],
    ])("opens beside the page for %s with access", async (_, admin, held) => {
        state.admin = admin
        state.held = held
        choose("beside")
        app()
        press()
        expect(await note()).toBeTruthy()
        expect(opened).not.toHaveBeenCalled()
    })

    it("gives nothing to someone without access", () => {
        state.held = []
        choose("beside")
        app()
        act(() => openNotebook())
        expect(panel()).toBeNull()
    })

    it("keeps the note across pages, and pops it out without losing text", async () => {
        choose("beside")
        app()
        press()
        fireEvent.change(await note(), { target: { value: "ring Sam" } })
        fireEvent.click(screen.getByRole("button", { name: "go to /two" }))
        expect((await note()).value).toBe("ring Sam")

        fireEvent.change(await note(), { target: { value: "ring Sam at 3" } })
        const view = fakeWindow()
        fireEvent.click(screen.getByRole("button", { name: "Pop out" }))
        await waitFor(() => expect(view.location.replace).toHaveBeenCalledWith("/notebook?note=7"))
        expect(state.saved.at(-1)).toBe("ring Sam at 3")
        expect(panel()).toBeNull()
    })

    it("brings the window forward instead of opening a panel while it is open", async () => {
        const { announceNotebookWindow, isNotebookWindowOpen } = await import("@/lib/notebook-presence")
        choose("beside")
        app()
        const gone = announceNotebookWindow()
        await waitFor(() => expect(isNotebookWindowOpen()).toBe(true))
        press()
        expect(opened).toHaveBeenCalled()
        expect(panel()).toBeNull()
        gone()
        await waitFor(() => expect(isNotebookWindowOpen()).toBe(false))
    })

    it.each([
        ["the window opens", async () => {
            const { announceNotebookWindow, isNotebookWindowOpen } = await import("@/lib/notebook-presence")
            const gone = announceNotebookWindow()
            return async () => {
                gone()
                await waitFor(() => expect(isNotebookWindowOpen()).toBe(false))
            }
        }],
        ["another tab takes the panel", async () => {
            const other = new BroadcastChannel("goldilocks-notebook-presence")
            other.postMessage("panel-taken")
            return () => other.close()
        }],
        ["Settings goes back to the window", async () => {
            const { result } = renderHook(() => useNotebookPlace())
            act(() => result.current[1]("window"))
            return () => {}
        }],
    ])("keeps a note that cannot be saved when %s, until it is saved", { timeout: 20_000 }, async (_, takeOver) => {
        choose("beside")
        app()
        press()
        state.offline = true
        fireEvent.change(await note(), { target: { value: "ring Sam" } })
        const done = await takeOver()

        expect(await screen.findByText(/stays here until it is saved/, undefined, { timeout: 3000 })).toBeTruthy()
        expect((await note()).value).toBe("ring Sam")
        const leave = new Event("beforeunload", { cancelable: true })
        window.dispatchEvent(leave)
        expect(leave.defaultPrevented).toBe(true)

        state.offline = false
        window.dispatchEvent(new Event("online"))
        await waitFor(() => expect(panel()).toBeNull(), { timeout: 8000 })
        expect(state.saved).toEqual(["ring Sam"])
        await done()
    })
})
