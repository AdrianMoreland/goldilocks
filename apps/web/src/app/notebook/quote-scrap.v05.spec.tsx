// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import type { NotebookQuote, ParsedNote } from "@goldilocks/shared-types"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { preview } from "@/config/features"
import { catalogueFrom, readNote } from "./note-model"
import type { NoteSession } from "./note-session"
import { QuoteSection } from "./quote-section"

const open = vi.hoisted(() => vi.fn())
// Invented figures: gold was 2000 when the saved quote was made and is 1800 now.
const product = { id: 1, sku: "GOLD-1OZ-BAR", name: "1oz Gold Bar", metalType: "GOLD" as const, category: "BAR", weight: 31.1035, spreadBuy: -0.02, spreadSell: 0.035 }

vi.mock("@/lib/notebook-channel", async (real) => ({ ...(await real<object>()), openInTradeTool: open, requestTradeList: vi.fn() }))
vi.mock("@/hooks/use-market-data.hook", () => ({
    useMarketData: () => ({ products: [product], spotPrices: [{ metalType: "GOLD", priceEur: 1800 }], freshness: { state: "live" }, snapshotAt: null }),
}))
vi.mock("@/api/notebook.api", () => ({ useNotebookApi: () => ({}) }))
vi.mock("@/api/market-mode.api", () => ({ useMarketModeApi: () => ({ getMarketMode: async () => ({}) }) }))
vi.mock("@/api/settings.api", () => ({ useSettingsApi: () => ({ quoteTemplate: async () => ({}) }), useMyPreferences: () => ({ prefs: { quote: {} } }) }))
vi.mock("@/contexts/auth-context", () => ({ useAuth: () => ({ user: null }) }))
vi.mock("../dashboard/context/pricing-settings-context", () => ({
    PricingSettingsProvider: ({ children }: { children: React.ReactNode }) => children,
    usePricingSettings: () => ({ getAdjustmentDelta: () => 0, adjustmentsReady: true }),
}))

const quote: NotebookQuote = {
    id: 5,
    noteId: 1,
    version: 1,
    side: "selling",
    total: 1960,
    createdAt: new Date().toISOString(),
    sentAt: null,
    lines: [{ productId: 1, product: product.name, metalType: "GOLD", weight: 31.1035, quantity: 1, percent: 2, spot: 2000, unitPrice: 1960, lineTotal: 1960 }],
}
const SCRAP = JSON.stringify({ category: "22ct", weight: 10 })

function show({ typed, saved = true }: { typed?: string; saved?: boolean } = {}) {
    const text = "2x 1oz Gold Bar 2%"
    const corrections = { type: "buyback", "scrap:0": SCRAP, ...(typed ? { "spot:GOLD": typed } : {}) }
    const parsed: ParsedNote = readNote(text, corrections, catalogueFrom([product] as never), new Date())
    const state = { id: 1, draft: { text, corrections }, saved: { quotes: saved ? [quote] : [], contact: null }, writtenAt: new Date() }
    const session = { subscribe: () => () => {}, getState: () => state, change: vi.fn(), save: vi.fn() } as unknown as NoteSession
    render(
        <QueryClientProvider client={new QueryClient()}>
            <QuoteSection session={session} parsed={parsed} />
        </QueryClientProvider>,
    )
}

const click = async (name: string) => {
    const button = await screen.findByRole("button", { name })
    await waitFor(() => expect((button as HTMLButtonElement).disabled).toBe(false))
    fireEvent.click(button)
    await waitFor(() => expect(open).toHaveBeenCalled())
    return open.mock.calls.at(-1)![0]
}
const line = { productId: 1, productName: product.name, quantity: 2, percent: 2 }
const scrap = [{ category: "22ct", weight: 10 }]

beforeEach(() => {
    open.mockReset().mockResolvedValue(true)
    preview.v05 = true
})
afterEach(() => {
    preview.v05 = false
    cleanup()
})

describe("opening a note's scrap in the Trade tool", () => {
    it("sends the note's current lines at the live spot, never the old quote's", async () => {
        show()
        expect(await click("Open gold scrap in Trade tool")).toEqual({ metal: "GOLD", side: "selling", spot: 1800, items: [line], scrap, liveSpot: true })
    })

    it("sends the note's typed spot", async () => {
        show({ typed: "1750" })
        expect(await click("Open gold scrap in Trade tool")).toEqual({ metal: "GOLD", side: "selling", spot: 1750, items: [line], scrap })
    })

    it("does the same from the saved quote's own open button", async () => {
        show()
        expect(await click("Open in Trade tool")).toMatchObject({ spot: 1800, items: [line], scrap, liveSpot: true })
    })

    it("sends the note's products when nothing is saved yet", async () => {
        show({ saved: false })
        expect((await click("Open gold scrap in Trade tool")).items).toEqual([line])
    })
})

describe("copying from a note that holds scrap", () => {
    const names = ["Copy trade sheet rows", "WhatsApp message", "Email message"]
    // A quote that still matches the note: two bars.
    const matching = () => {
        quote.lines[0]!.quantity = 2
    }
    const disabled = async (name: string) => (await screen.findByRole<HTMLButtonElement>("button", { name })).disabled

    it("switch on: no message and no rows", async () => {
        matching()
        show()
        for (const name of names) expect(await disabled(name), name).toBe(true)
    })

    it("switch off: as before", async () => {
        matching()
        preview.v05 = false
        show()
        for (const name of names) expect(await disabled(name), name).toBe(false)
        expect(screen.queryByText("Scrap 22ct 10g")).toBeNull()
    })
})
