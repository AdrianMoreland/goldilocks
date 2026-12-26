// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { cleanup, render, screen } from "@testing-library/react"
import { MemoryRouter } from "react-router-dom"
import { afterEach, describe, expect, it, vi } from "vitest"
import { capabilitiesFor, UserPreferencesSchema } from "@goldilocks/shared-types"
import { preview } from "@/config/features"
import SettingsPage from "./page"

vi.mock("@/contexts/auth-context", () => ({
    useAuth: () => ({ user: { id: "u1", role: "SALES" }, isAdmin: false, capabilities: capabilitiesFor({ branchRegion: "IE", admin: false }) }),
}))
vi.mock("@/api/permissions.api", () => ({ useMyPermissions: () => ({ can: () => false }) }))
vi.mock("@/api/settings.api", () => ({
    useMyPreferences: () => ({ prefs: UserPreferencesSchema.parse({}), save: () => {} }),
    useSettingsApi: () => ({ sessions: async () => [] }),
}))
vi.mock("@/contexts/theme-preference-context", () => ({ useThemePreference: () => ({ preference: { source: "tweakcn", value: "" }, update: () => {} }) }))
vi.mock("@/contexts/docks-context", () => ({ useThemeEditorDock: () => ({ open: false, toggle: () => {} }) }))
vi.mock("@/hooks/use-theme", () => ({ useTheme: () => ({ theme: "light", setTheme: () => {} }) }))
vi.mock("@/components/layouts/base-layout", () => ({ BaseLayout: ({ children }: { children: React.ReactNode }) => children }))

afterEach(() => {
    cleanup()
    preview.v17 = false
})

describe.each([false, true])("preview v17 = %s", (on) => {
    it("offers Open on Today in Settings only when on", () => {
        preview.v17 = on
        render(
            <QueryClientProvider client={new QueryClient()}>
                <MemoryRouter><SettingsPage /></MemoryRouter>
            </QueryClientProvider>,
        )
        expect(screen.queryByRole("switch", { name: "Open on Today" }) !== null).toBe(on)
    })
})
