// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { MemoryRouter } from "react-router-dom"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { capabilitiesFor, type BranchRegion, type PermissionKey } from "@goldilocks/shared-types"
import { preview } from "@/config/features"
import { HelpRow } from "./help-row"

const state = vi.hoisted(() => ({
    region: "IE" as BranchRegion | null,
    admin: false,
    held: [] as PermissionKey[],
    open: false,
    toggle: vi.fn(),
}))
vi.mock("@/contexts/auth-context", () => ({
    useAuth: () => ({
        capabilities: capabilitiesFor({ branchRegion: state.region, admin: state.admin }),
        isAdmin: state.admin,
        user: { admin: state.admin, branch: state.region ? { region: state.region } : null },
    }),
}))
vi.mock("@/api/permissions.api", () => ({
    useMyPermissions: () => ({ can: (key: PermissionKey) => state.admin || state.held.includes(key) }),
}))
vi.mock("@/contexts/docks-context", () => ({ useAssistantDock: () => ({ open: state.open, toggle: state.toggle }) }))
vi.mock("@/hooks/use-knowledge.hook", () => ({ useKnowledgeLibrary: () => ({ library: { bySlug: new Map() } }) }))

const STAFF: PermissionKey[] = ["page.dashboard", "page.knowledge", "page.notebook", "assistant.use"]
const show = (onStartTour?: () => void) =>
    render(
        <MemoryRouter>
            <HelpRow onStartTour={onStartTour} />
        </MemoryRouter>,
    )
const button = (name: string) => screen.queryByRole("button", { name })
const entries = () => screen.queryAllByRole("button").map((el) => el.textContent?.trim())

beforeEach(() => {
    state.region = "IE"
    state.admin = false
    state.held = STAFF
    state.open = false
    state.toggle.mockClear()
    preview.v18 = true
})
afterEach(() => {
    cleanup()
    preview.v18 = false
    preview.v19 = false
})

describe("help row switched off", () => {
    it("renders nothing", () => {
        preview.v18 = false
        const { container } = show(() => {})
        expect(container.innerHTML).toBe("")
    })
})

describe("help row switched on", () => {
    it.each([
        ["Irish Sales", false],
        ["Irish Manager", false],
        ["Admin", true],
    ])("offers %s the assistant, the words and the shortcuts", (_name, admin) => {
        state.admin = admin
        show()
        expect(entries()).toEqual(["Ask the assistant", "What the words mean", "Keyboard shortcuts"])
    })

    it("offers a UK branch nothing, and leaves no row behind", () => {
        state.region = "UK"
        const { container } = show()
        expect(entries()).toEqual([])
        expect(container.firstElementChild?.childElementCount).toBe(0)
    })

    it("opens the assistant, and does not close one already open", () => {
        show()
        fireEvent.click(button("Ask the assistant")!)
        expect(state.toggle).toHaveBeenCalledTimes(1)
        cleanup()
        state.open = true
        show()
        fireEvent.click(button("Ask the assistant")!)
        expect(state.toggle).toHaveBeenCalledTimes(1)
    })

    it("lists the words with their meanings", () => {
        show()
        fireEvent.click(button("What the words mean")!)
        expect(screen.getByRole("dialog").textContent).toContain("The live market price of the metal itself")
        expect(screen.getByRole("dialog").textContent).toContain("Buyback")
    })

    it("lists only the shortcuts the person can use", () => {
        state.held = ["page.dashboard"]
        show()
        fireEvent.click(button("Keyboard shortcuts")!)
        const text = screen.getByRole("dialog").textContent
        expect(text).toContain("Focus search")
        expect(text).not.toContain("Open the Notebook")
        expect(text).not.toContain("Admin console")
    })

    it("hides the shortcuts from someone who cannot open Pricing", () => {
        state.held = ["page.knowledge"]
        show()
        expect(button("Keyboard shortcuts")).toBeNull()
    })

    // jsdom applies no CSS, so this holds the rule to the markup it has to match.
    it("hides the whole row on phones when the shortcuts are all there is", () => {
        const alone = ":scope > [data-desktop-only]:only-child"
        state.region = "ES"
        state.held = ["page.dashboard"]
        const { container } = show()
        const row = screen.getByRole("group", { name: "Help" })
        expect(row.className).toContain("phone:has-[>[data-desktop-only]:only-child]:hidden")
        expect(container.firstElementChild!.querySelector(alone)).not.toBeNull()
        cleanup()
        state.region = "IE"
        expect(show().container.firstElementChild!.querySelector(alone)).toBeNull()
    })

    it("shows the tour entry only with its own switch on and a tour to start", () => {
        const start = vi.fn()
        show(start)
        expect(button("Show me around")).toBeNull()
        cleanup()
        preview.v19 = true
        show()
        expect(button("Show me around")).toBeNull()
        cleanup()
        show(start)
        fireEvent.click(button("Show me around")!)
        expect(start).toHaveBeenCalled()
    })

    it("offers the tour on its own with its switch on and the row's switch off", () => {
        preview.v18 = false
        preview.v19 = true
        show(() => {})
        expect(entries()).toEqual(["Show me around"])
    })
})
