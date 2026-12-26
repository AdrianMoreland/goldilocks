// @vitest-environment jsdom
import { DEFAULT_ROLE_PERMISSIONS, GRAMS_PER_TROY_OUNCE } from "@goldilocks/shared-types"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { MemoryRouter } from "react-router-dom"
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"
import { CommandSearch } from "@/components/command-search"
import { SharedTools } from "@/components/shared-tools"
import { preview } from "@/config/features"

const calculateMelt = vi.fn()
let workbook = true
let permissions: string[] = []

vi.mock("@/contexts/auth-context", () => ({
    useAuth: () => ({ user: { id: "u1", admin: false }, isAdmin: false, capabilities: { pricingWorkbook: workbook } }),
}))
vi.mock("@/api/permissions.api", () => ({
    useMyPermissions: () => ({ can: (key: string) => permissions.includes(key) }),
}))
vi.mock("@/api/trade.api", () => ({ useTradeApi: () => ({ calculateMelt }) }))
vi.mock("@/app/knowledge/components/assistant-panel", () => ({ AssistantToggle: () => null }))
vi.mock("@/components/notebook-button", () => ({ NotebookButton: () => null }))

beforeAll(() => {
    // cmdk needs both; jsdom has neither.
    vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} })
    Element.prototype.scrollIntoView = () => {}
})
beforeEach(() => {
    localStorage.clear()
    sessionStorage.clear()
    workbook = true
    permissions = ["page.dashboard"]
    calculateMelt.mockReset().mockResolvedValue({
        category: "24ct", metal: "GOLD", spot: 2000, spotPerGram: 64.3, meltFactor: 1, purity: 0.999, weight: 31.1035, meltValue: 1900,
    })
})
afterEach(() => {
    preview.v04 = false
    cleanup()
})

function page(paletteOpen = false) {
    const client = new QueryClient()
    return render(
        <QueryClientProvider client={client}>
            <MemoryRouter>
                <SharedTools />
                <CommandSearch open={paletteOpen} onOpenChange={() => {}} />
            </MemoryRouter>
        </QueryClientProvider>,
    )
}
const openFromHeader = () => fireEvent.click(screen.getByRole("button", { name: "Calculators" }))
const choose = (name: string) => fireEvent.mouseDown(screen.getByRole("tab", { name }))

describe("switch off", () => {
    it("has no header button and nothing in Ctrl+K", () => {
        page(true)
        expect(screen.queryByRole("button", { name: "Calculators" })).toBeNull()
        expect(screen.queryByText("Open Calculators")).toBeNull()
        expect(screen.queryByText("Windows")).toBeNull()
    })
})

describe("switch on", () => {
    beforeEach(() => {
        preview.v04 = true
    })

    it("opens from the header and works out VAT", () => {
        page()
        openFromHeader()
        choose("VAT")
        fireEvent.change(screen.getAllByRole("spinbutton")[0]!, { target: { value: "100" } })
        expect(screen.getByText("€123.00")).toBeTruthy()
    })

    it("opens from Ctrl+K", () => {
        page(true)
        fireEvent.click(screen.getByText("Open Calculators"))
        expect(screen.getByRole("tab", { name: "Percentage" })).toBeTruthy()
    })

    it("remembers the calculator used last", () => {
        page()
        openFromHeader()
        choose("Weight")
        fireEvent.click(screen.getByRole("button", { name: "Close" }))
        openFromHeader()
        expect(screen.getByRole("tab", { name: "Weight" }).getAttribute("aria-selected")).toBe("true")
    })

    it("asks the melt API and sends no spot unless a card is frozen", async () => {
        page()
        openFromHeader()
        choose("Melt")
        await waitFor(() => expect(screen.getByText(/1,900/)).toBeTruthy())
        expect(calculateMelt).toHaveBeenCalledWith({ category: "24ct", weight: GRAMS_PER_TROY_OUNCE, customSpot: undefined })
    })

    it("quotes melt from the frozen card", async () => {
        sessionStorage.setItem("dashboard:u1:spot-overrides", JSON.stringify({ GOLD: 2100 }))
        page()
        openFromHeader()
        choose("Melt")
        await waitFor(() => expect(calculateMelt).toHaveBeenCalledWith({ category: "24ct", weight: GRAMS_PER_TROY_OUNCE, customSpot: 2100 }))
        expect(screen.getByText(/card frozen/)).toBeTruthy()
    })

    it.each(["SALES", "MANAGER", "ADMIN"] as const)("offers all five to %s with the workbook", (role) => {
        permissions = [...DEFAULT_ROLE_PERMISSIONS[role]]
        page()
        openFromHeader()
        expect(screen.getAllByRole("tab")).toHaveLength(5)
    })

    it.each([
        ["a branch without the workbook", false, ["page.dashboard"]],
        ["a role without the pricing page", true, []],
    ])("offers no melt to %s", (_who, hasWorkbook, held) => {
        workbook = hasWorkbook
        permissions = held
        localStorage.setItem("dashboard:u1:calculator-last", JSON.stringify("melt"))
        page()
        openFromHeader()
        expect(screen.queryByRole("tab", { name: "Melt" })).toBeNull()
        expect(screen.getByRole("tab", { name: "Percentage" }).getAttribute("aria-selected")).toBe("true")
        expect(calculateMelt).not.toHaveBeenCalled()
    })
})
