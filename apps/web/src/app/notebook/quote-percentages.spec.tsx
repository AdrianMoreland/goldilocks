// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { cleanup, render, screen } from "@testing-library/react"
import type { ParsedNote } from "@goldilocks/shared-types"
import { afterEach, describe, expect, it, vi } from "vitest"
import { catalogueFrom, readNote } from "./note-model"
import type { NoteSession } from "./note-session"
import { QuoteSection } from "./quote-section"

const product = { id: 1, sku: "GOLD-1OZ-BAR", name: "1oz Gold Bar", metalType: "GOLD" as const, category: "BAR", weight: 31.1035, spreadBuy: -0.02, spreadSell: 0.035 }
const state = vi.hoisted(() => ({ weekend: true, unavailable: true }))

vi.mock("@/lib/notebook-channel", async (real) => ({ ...(await real<object>()), openInTradeTool: vi.fn(), requestTradeList: vi.fn() }))
vi.mock("@/hooks/use-market-data.hook", () => ({
    useMarketData: () => ({ products: [product], spotPrices: [{ metalType: "GOLD", priceEur: 1800 }], freshness: { state: "live" }, snapshotAt: null }),
}))
vi.mock("@/api/notebook.api", () => ({ useNotebookApi: () => ({}) }))
vi.mock("@/api/market-mode.api", () => ({
    useMarketModeApi: () => ({ getMarketMode: async () => ({ weekend: state.weekend, volatile: false, shortage: false }) }),
}))
vi.mock("@/api/settings.api", () => ({ useSettingsApi: () => ({ quoteTemplate: async () => ({}) }), useMyPreferences: () => ({ prefs: { quote: {} } }) }))
vi.mock("@/contexts/auth-context", () => ({ useAuth: () => ({ user: null }) }))
vi.mock("../dashboard/context/pricing-settings-context", () => ({
    PricingSettingsProvider: ({ children }: { children: React.ReactNode }) => children,
    usePricingSettings: () => ({ getAdjustmentDelta: () => 0, adjustmentsReady: true, adjustmentsUnavailable: state.unavailable }),
}))

function show() {
    const text = "2x 1oz Gold Bar 2%"
    const corrections = { type: "buyback" }
    const parsed: ParsedNote = readNote(text, corrections, catalogueFrom([product] as never), new Date())
    const note = { id: 1, draft: { text, corrections }, saved: { quotes: [], contact: null }, writtenAt: new Date() }
    const session = { subscribe: () => () => {}, getState: () => note, change: vi.fn(), save: vi.fn() } as unknown as NoteSession
    render(
        <QueryClientProvider client={new QueryClient()}>
            <QuoteSection session={session} parsed={parsed} />
        </QueryClientProvider>,
    )
}
const refused = /Could not load the market mode percentages/

afterEach(cleanup)

describe("a note's prices when the shared percentages could not be loaded", () => {
    it("are not worked out while a mode is on: the standard ones may be wrong", async () => {
        Object.assign(state, { weekend: true, unavailable: true })
        show()
        expect(await screen.findByText(refused)).toBeTruthy()
    })

    it.each([
        ["no mode is on, as no percentage is used", false, true],
        ["they did load", true, false],
    ])("are worked out when %s", async (_why, weekend, unavailable) => {
        Object.assign(state, { weekend, unavailable })
        show()
        expect(await screen.findByRole("button", { name: "Price and save quote" })).toBeTruthy()
        expect(screen.queryByText(refused)).toBeNull()
    })
})
