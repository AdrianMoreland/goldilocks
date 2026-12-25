// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { MemoryRouter } from "react-router-dom"
import { afterEach, describe, expect, it, vi } from "vitest"
import { queryKeys } from "@/lib/query-keys"
import CustomerScreenPage from "./page"

const now = new Date().toISOString()
const snapshot = (priceSell: number) => ({
    products: [{ id: 1, sku: "SKU-1", name: "1oz Gold Bar", metalType: "GOLD", category: "BAR", weight: 31.1035, priceSell, priceBuy: 1911 }],
    spotPrices: [{ metalType: "GOLD", priceEur: 1999, isFallback: false }],
    historicSpot: [],
    degradedMetals: [],
    snapshotAt: now,
    lastFetchAt: now,
    autoRefreshPaused: false,
})

const api = vi.hoisted(() => ({ getMarketData: vi.fn(), getSpotStatus: vi.fn(), recalculate: vi.fn(), refreshMarketData: vi.fn() }))
vi.mock("@/api/market-data.api", () => ({ useMarketDataApi: () => api }))
vi.mock("@/api/admin.api", () => ({ useAdminApi: () => ({ retryMetal: vi.fn() }) }))
vi.mock("@/contexts/auth-context", () => ({ useAuth: () => ({ user: { id: "test-user" } }) }))

describe("customer screen after a dashboard spot override", () => {
    afterEach(cleanup)

    it("shows the server price, not the recalculated one left in the shared cache", async () => {
        api.getMarketData.mockResolvedValue(snapshot(2077))
        api.getSpotStatus.mockResolvedValue({ snapshotAt: now, lastFetchAt: now, autoRefreshPaused: false })
        const client = new QueryClient()
        // What the dashboard's recalculation writes for a typed or frozen spot.
        client.setQueryData(queryKeys.marketData.all, snapshot(3555))
        render(
            <QueryClientProvider client={client}>
                <MemoryRouter>
                    <CustomerScreenPage />
                </MemoryRouter>
            </QueryClientProvider>,
        )
        expect(screen.queryByText("€3,555")).toBeNull()
        expect(await screen.findByText("€2,077")).toBeTruthy()
        expect(screen.queryByText("€3,555")).toBeNull()
    })
})
