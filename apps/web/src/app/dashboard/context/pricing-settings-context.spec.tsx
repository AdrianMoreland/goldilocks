// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { renderHook, waitFor } from "@testing-library/react"
import type { ReactNode } from "react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { DEFAULT_ADJUSTMENTS } from "@goldilocks/shared-types"
import { PricingSettingsProvider, usePricingSettings } from "./pricing-settings-context"

const api = vi.hoisted(() => ({
    getMarketMode: vi.fn(),
    setMarketMode: vi.fn(),
    getAdjustments: vi.fn(),
    setAdjustments: vi.fn(),
}))
vi.mock("@/api/market-mode.api", () => ({ useMarketModeApi: () => api }))
vi.mock("@/contexts/auth-context", () => ({ useAuth: () => ({ isAdmin: false, user: { role: "SALES" } }) }))

const METALS = ["GOLD", "SILVER", "PLATINUM", "PALLADIUM"] as const

// The deltas the app applied before the percentages moved to the server, written out by hand: [buy, sell].
const PGM = { standard: [0, 0], weekend: [0.05, 0.05], volatile: [0.025, 0.025], shortage: [0, 0] }
const BEFORE = {
    GOLD: { standard: [0, 0], weekend: [0.025, 0.025], volatile: [0.005, 0.005], shortage: [-0.0075, 0.01] },
    SILVER: { standard: [0, 0], weekend: [0.05, 0.05], volatile: [0.0125, 0.0125], shortage: [-0.01, 0.025] },
    PLATINUM: PGM,
    PALLADIUM: PGM,
}

function settings() {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const wrapper = ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={client}>
            <PricingSettingsProvider>{children}</PricingSettingsProvider>
        </QueryClientProvider>
    )
    return { client, ...renderHook(usePricingSettings, { wrapper }) }
}

const mode = (on: Partial<Record<"weekend" | "volatile" | "shortage", boolean>>) =>
    api.getMarketMode.mockResolvedValue({ weekend: false, volatile: false, shortage: false, updatedBy: null, updatedAt: null, ...on })

describe("shared mode percentages", () => {
    beforeEach(() => vi.resetAllMocks())

    describe.each(["from the server", "when the server cannot answer"])("%s", (source) => {
        beforeEach(() => {
            if (source === "from the server")
                api.getAdjustments.mockResolvedValue({ groups: DEFAULT_ADJUSTMENTS, updatedBy: null, updatedAt: null })
            else api.getAdjustments.mockRejectedValue(new Error("404"))
        })

        it.each(["standard", "weekend", "volatile", "shortage"] as const)("applies the same %s figures as before", async (name) => {
            mode(name === "standard" ? {} : { [name]: true })
            const { result } = settings()
            await waitFor(() => {
                expect(result.current.adjustmentsReady).toBe(true)
                expect(result.current.activeStatusLabel === "STANDARD").toBe(name === "standard")
            })
            for (const metal of METALS) {
                const [buy, sell] = BEFORE[metal][name]
                expect([result.current.getAdjustmentDelta(metal, "buy") || 0, result.current.getAdjustmentDelta(metal, "sell")]).toEqual([buy, sell])
            }
        })
    })

    it("stays ready on the standard figures while a failed fetch is retried", async () => {
        mode({})
        api.getAdjustments.mockRejectedValue(new Error("offline"))
        const { result, client } = settings()
        await waitFor(() => expect(result.current.adjustmentsUnavailable).toBe(true))

        // The next poll, still unanswered.
        api.getAdjustments.mockReturnValue(new Promise(() => {}))
        void client.refetchQueries()
        await waitFor(() => expect(client.isFetching()).toBeGreaterThan(0))

        expect(result.current.adjustmentsReady).toBe(true)
        expect(result.current.adjustmentsUnavailable).toBe(true)
    })

    it("prices with what an admin saved for everyone", async () => {
        mode({ weekend: true })
        const groups = { ...DEFAULT_ADJUSTMENTS, SILVER: { ...DEFAULT_ADJUSTMENTS.SILVER, wkdSell: 0.08 } }
        api.getAdjustments.mockResolvedValue({ groups, updatedBy: "Ann", updatedAt: "2026-10-01T09:30:00.000Z" })
        const { result } = settings()
        await waitFor(() => expect(result.current.getAdjustmentDelta("SILVER", "sell")).toBe(0.08))
        expect(result.current.adjustmentsUnavailable).toBe(false)
    })
})
