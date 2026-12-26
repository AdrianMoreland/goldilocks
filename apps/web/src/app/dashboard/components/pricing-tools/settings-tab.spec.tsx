// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { cleanup, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { MemoryRouter } from "react-router-dom"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { DEFAULT_ADJUSTMENTS } from "@goldilocks/shared-types"
import { preview } from "@/config/features"
import { PricingSettingsProvider } from "../../context/pricing-settings-context"
import { SettingsTab } from "./settings-tab"

const api = vi.hoisted(() => ({ getMarketMode: vi.fn(), setMarketMode: vi.fn(), getAdjustments: vi.fn(), setAdjustments: vi.fn() }))
const held = vi.hoisted(() => ({ notebook: true }))
vi.mock("@/api/permissions.api", () => ({ useMyPermissions: () => ({ can: () => held.notebook }) }))
vi.mock("@/api/market-mode.api", () => ({ useMarketModeApi: () => api }))
vi.mock("@/contexts/auth-context", () => ({ useAuth: () => ({ isAdmin: true, user: { id: "u1", role: "ADMIN" } }) }))
vi.mock("@/app/admin/components/admin-actions", () => ({ AdminActions: () => null }))

async function show() {
    render(
        <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
            <MemoryRouter>
                <PricingSettingsProvider>
                    <SettingsTab />
                </PricingSettingsProvider>
            </MemoryRouter>
        </QueryClientProvider>,
    )
    const field = screen.getByLabelText("GOLD Weekend Buyback")
    await waitFor(() => expect(field).not.toHaveAttribute("readonly"))
    return { field, user: userEvent.setup() }
}

const save = () => screen.queryByRole("button", { name: "Save for everyone" })

describe("SettingsTab percentages", () => {
    beforeEach(() => {
        vi.resetAllMocks()
        api.getMarketMode.mockResolvedValue({ weekend: false, volatile: false, shortage: false, updatedBy: null, updatedAt: null })
        api.getAdjustments.mockResolvedValue({ groups: DEFAULT_ADJUSTMENTS, updatedBy: null, updatedAt: null })
    })
    afterEach(cleanup)

    it("does not save an emptied field as 0%", async () => {
        const { field, user } = await show()
        await user.clear(field)
        await user.tab()
        expect(field).toHaveValue(null)
        expect(save()).toBeDisabled()

        await user.type(field, "0")
        expect(save()).toBeEnabled()
    })

    it("has nothing to save once a field is typed back to the saved figure", async () => {
        const { field, user } = await show()
        await user.clear(field)
        await user.type(field, "3")
        expect(save()).toBeEnabled()

        await user.clear(field)
        await user.type(field, "2.5")
        expect(save()).not.toBeInTheDocument()
    })
})

describe("SettingsTab Notebook choice", () => {
    const choice = () => screen.queryByRole("switch", { name: "Open the Notebook beside the page" })

    beforeEach(() => {
        held.notebook = true
        preview.v13 = true
        localStorage.clear()
        api.getMarketMode.mockResolvedValue({ weekend: false, volatile: false, shortage: false, updatedBy: null, updatedAt: null })
        api.getAdjustments.mockResolvedValue({ groups: DEFAULT_ADJUSTMENTS, updatedBy: null, updatedAt: null })
    })
    afterEach(() => {
        cleanup()
        preview.v13 = false
    })

    it("is absent with preview.v13 off", async () => {
        preview.v13 = false
        await show()
        expect(choice()).toBeNull()
    })

    it("is absent without access to the Notebook", async () => {
        held.notebook = false
        await show()
        expect(choice()).toBeNull()
    })

    it("starts at the window, and remembers beside", async () => {
        const { user } = await show()
        expect(choice()).not.toBeChecked()
        await user.click(choice()!)
        expect(choice()).toBeChecked()
        expect(localStorage.getItem("dashboard:u1:notebook-place")).toBe('"beside"')
        await user.click(choice()!)
        expect(localStorage.getItem("dashboard:u1:notebook-place")).toBe('"window"')
    })
})
