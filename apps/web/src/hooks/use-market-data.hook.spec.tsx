// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react"
import { onlineManager, QueryClient, QueryClientProvider } from "@tanstack/react-query"
import type { ReactNode } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { statusRetryDelay, useMarketData, useRetryMetalSpot } from "./use-market-data.hook"

const api = vi.hoisted(() => ({
    getMarketData: vi.fn(),
    getSpotStatus: vi.fn(),
    recalculate: vi.fn(),
    refreshMarketData: vi.fn(),
}))
const admin = vi.hoisted(() => ({ retryMetal: vi.fn() }))
const toast = vi.hoisted(() => Object.assign(vi.fn(), { error: vi.fn(), warning: vi.fn(), success: vi.fn(), dismiss: vi.fn() }))

vi.mock("@/api/market-data.api", () => ({ useMarketDataApi: () => api }))
vi.mock("@/api/admin.api", () => ({ useAdminApi: () => admin }))
vi.mock("sonner", () => ({ toast }))

const times = { snapshotAt: "2026-01-05T10:00:00.000Z", lastFetchAt: "2026-01-05T10:00:00.000Z", autoRefreshPaused: false }

function render() {
    const client = new QueryClient()
    const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>
    return renderHook(() => ({ ...useMarketData({ quiet: true }), retry: useRetryMetalSpot() }), { wrapper })
}
const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))

describe("statusRetryDelay", () => {
    it("doubles from 5 seconds and stops at the 2 minute poll", () => {
        expect([0, 1, 2, 3, 4, 5, 20].map(statusRetryDelay)).toEqual([5_000, 10_000, 20_000, 40_000, 80_000, 120_000, 120_000])
    })
})

describe("feed status", () => {
    beforeEach(() => {
        vi.useFakeTimers()
        vi.clearAllMocks()
        api.getMarketData.mockResolvedValue({ ...times, spotPrices: [], historicSpot: [], products: [] })
        api.getSpotStatus.mockResolvedValue(times)
    })
    afterEach(() => {
        cleanup()
        onlineManager.setOnline(true)
        vi.useRealTimers()
    })

    it("goes live, retrying, offline, then live again", async () => {
        api.getSpotStatus.mockRejectedValue(new Error("down"))
        const { result } = render()
        await wait(10)
        expect(result.current.feedStatus).toBe("retrying")
        await wait(5_000)
        expect(result.current.feedStatus).toBe("retrying")
        await wait(10_000)
        expect(result.current.feedStatus).toBe("offline")
        expect(toast.error).toHaveBeenCalledTimes(1)

        api.getSpotStatus.mockResolvedValue(times)
        await wait(20_000)
        expect(result.current.feedStatus).toBe("live")
        expect(toast.dismiss).toHaveBeenCalledWith("price-feed-offline")
    })

    it("finishes a card's Retry while the status check is still failing", async () => {
        api.getSpotStatus.mockRejectedValue(new Error("down"))
        admin.retryMetal.mockResolvedValue({})
        const { result } = render()
        await wait(10)
        await act(async () => result.current.retry.mutate("GOLD"))
        await wait(10)
        expect(result.current.retry.isPending).toBe(false)
        expect(toast.success).toHaveBeenCalledWith("Gold price fetched")
    })

    it("reads offline as soon as the browser loses its connection", async () => {
        const { result } = render()
        await wait(10)
        expect(result.current.feedStatus).toBe("live")
        await act(async () => onlineManager.setOnline(false))
        expect(result.current.feedStatus).toBe("offline")
    })
})

describe("customerFacing", () => {
    beforeEach(() => {
        vi.useFakeTimers()
        vi.clearAllMocks()
        api.getMarketData.mockResolvedValue({ ...times, spotPrices: [], historicSpot: [], products: [], priceWarning: "No price for gold" })
        api.getSpotStatus.mockRejectedValue(new Error("down"))
    })
    afterEach(() => {
        cleanup()
        vi.useRealTimers()
    })

    it("raises no toast for a price warning or a lost feed", async () => {
        const client = new QueryClient()
        const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>
        const { result } = renderHook(() => useMarketData({ customerFacing: true }), { wrapper })
        await wait(20_000)
        expect(result.current.feedStatus).toBe("offline")
        for (const call of [toast, toast.error, toast.warning]) expect(call).not.toHaveBeenCalled()
    })
})
