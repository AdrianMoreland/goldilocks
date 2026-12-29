// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { cleanup, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { MemoryRouter } from "react-router-dom"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { capabilitiesFor, UserPreferencesSchema } from "@goldilocks/shared-types"
import { preview } from "@/config/features"
import SettingsPage from "./page"

const held = vi.hoisted(() => ({ notebook: true }))
vi.mock("@/contexts/auth-context", () => ({
    useAuth: () => ({ user: { id: "u1", role: "SALES" }, isAdmin: false, capabilities: capabilitiesFor({ branchRegion: "IE", admin: false }) }),
}))
vi.mock("@/api/permissions.api", () => ({ useMyPermissions: () => ({ can: (key: string) => key === "page.notebook" && held.notebook }) }))
vi.mock("@/api/settings.api", () => ({
    useMyPreferences: () => ({ prefs: UserPreferencesSchema.parse({}), save: () => {} }),
    useSettingsApi: () => ({ sessions: async () => [] }),
}))
vi.mock("@/contexts/theme-preference-context", () => ({ useThemePreference: () => ({ preference: { source: "tweakcn", value: "" }, update: () => {} }) }))
vi.mock("@/contexts/docks-context", () => ({ useThemeEditorDock: () => ({ open: false, toggle: () => {} }) }))
vi.mock("@/hooks/use-theme", () => ({ useTheme: () => ({ theme: "light", setTheme: () => {} }) }))
vi.mock("@/components/layouts/base-layout", () => ({ BaseLayout: ({ children }: { children: React.ReactNode }) => children }))

const show = () =>
    render(
        <QueryClientProvider client={new QueryClient()}>
            <MemoryRouter><SettingsPage /></MemoryRouter>
        </QueryClientProvider>,
    )
const choice = () => screen.queryByRole("switch", { name: "Open the Notebook beside the page" })

describe("Settings: where the Notebook opens", () => {
    beforeEach(() => {
        held.notebook = true
        preview.v13 = true
        localStorage.clear()
    })
    afterEach(() => {
        cleanup()
        preview.v13 = false
    })

    it("is absent with preview.v13 off", () => {
        preview.v13 = false
        show()
        expect(choice()).toBeNull()
    })

    it("is absent without access to the Notebook", () => {
        held.notebook = false
        show()
        expect(choice()).toBeNull()
    })

    it("sits under Profile & preferences, starts at the window, and remembers beside", async () => {
        show()
        const user = userEvent.setup()
        expect(document.getElementById("profile")).toContainElement(choice())
        expect(choice()).not.toBeChecked()
        await user.click(choice()!)
        expect(choice()).toBeChecked()
        expect(localStorage.getItem("dashboard:u1:notebook-place")).toBe('"beside"')
        await user.click(choice()!)
        expect(localStorage.getItem("dashboard:u1:notebook-place")).toBe('"window"')
    })
})
