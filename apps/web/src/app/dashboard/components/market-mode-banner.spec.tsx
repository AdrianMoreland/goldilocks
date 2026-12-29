// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { useState } from "react"
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"
import { preview } from "@/config/features"
import { MarketModeBanner } from "./market-mode-banner"

const state = vi.hoisted(() => ({
    settings: {} as Record<string, unknown>,
    toggleMode: vi.fn(),
    setActiveTab: vi.fn(),
    openTools: vi.fn(),
}))

vi.mock("../context/pricing-settings-context", () => ({ usePricingSettings: () => state.settings }))
vi.mock("../context/pricing-tools-context", () => ({
    usePricingTools: () => {
        const [marketModeOpen, setMarketModeOpen] = useState(false)
        return { setActiveTab: state.setActiveTab, openTools: state.openTools, marketModeOpen, setMarketModeOpen }
    },
}))

beforeAll(() => {
    globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} }
})

function show({ weekend = false, ...over }: Record<string, unknown> = {}) {
    state.settings = {
        modes: { weekend, volatile: false, shortage: false },
        activeStatusLabel: weekend ? "WEEKEND" : "STANDARD",
        canChangeModes: true,
        modesKnown: true,
        modesUnavailable: false,
        savingModes: false,
        modeChangedBy: "Mary Manager",
        modeChangedAt: "2026-10-02T09:00:00.000Z",
        adjustmentsUnavailable: false,
        toggleMode: state.toggleMode,
        ...over,
    }
    return render(<MarketModeBanner />)
}

afterEach(() => {
    cleanup()
    vi.clearAllMocks()
    preview.v03 = false
})

describe("market mode, preview.v03 off", () => {
    it("shows nothing in standard mode", () => {
        expect(show().container.innerHTML).toBe("")
    })

    it("shows only the strip while a mode is on, and Change opens the Settings tab", () => {
        show({ weekend: true })
        expect(screen.getByText("WEEKEND MODE ON")).toBeTruthy()
        expect(screen.queryByText(/Market mode:/)).toBeNull()
        fireEvent.click(screen.getByRole("button", { name: "Change" }))
        expect(state.setActiveTab).toHaveBeenCalledWith("settings")
        expect(state.openTools).toHaveBeenCalled()
        expect(screen.queryByRole("switch")).toBeNull()
    })
})

describe("market mode, preview.v03 on", () => {
    beforeEach(() => {
        preview.v03 = true
    })

    it("lets a manager switch Weekend on in two clicks", () => {
        show()
        fireEvent.click(screen.getByRole("button", { name: /Market mode: Standard/ }))
        fireEvent.click(screen.getByRole("switch", { name: "Weekend mode" }))
        expect(state.toggleMode).toHaveBeenCalledWith("weekend")
        expect(screen.getAllByRole("switch")).toHaveLength(3)
        expect(screen.getByText(/Last changed by Mary Manager/)).toBeTruthy()
    })

    it("keeps the strip while a mode is on, and Change opens the popup", () => {
        show({ weekend: true })
        expect(screen.getByText("WEEKEND MODE ON")).toBeTruthy()
        expect(screen.getByRole("button", { name: /Market mode: Weekend/ })).toBeTruthy()
        fireEvent.click(screen.getByRole("button", { name: "Change" }))
        expect(screen.getByRole("switch", { name: "Weekend mode" }).getAttribute("aria-checked")).toBe("true")
        expect(state.openTools).not.toHaveBeenCalled()
    })

    it("shows Sales the state and nothing to change it with", () => {
        show({ weekend: true, canChangeModes: false })
        expect(screen.getByText("Weekend")).toBeTruthy()
        expect(screen.queryByRole("button")).toBeNull()
        expect(screen.queryByRole("switch")).toBeNull()
    })

    it("does not say Standard before the server has answered, and holds the switches", () => {
        show({ modesKnown: false })
        fireEvent.click(screen.getByRole("button", { name: /Market mode: loading/ }))
        expect((screen.getByRole("switch", { name: "Weekend mode" }) as HTMLButtonElement).disabled).toBe(true)
    })
})
