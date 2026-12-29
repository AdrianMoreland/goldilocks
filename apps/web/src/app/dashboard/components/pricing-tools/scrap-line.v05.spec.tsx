// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { TooltipProvider } from "@/components/ui/tooltip"
import { preview } from "@/config/features"
import { correctItem, readNote } from "@/app/notebook/note-model"
import { appendTradeList } from "@/app/notebook/import-list"
import { readNoteScrap } from "@/app/notebook/note-scrap"
import { tradeListSchema } from "@/lib/notebook-channel"
import { quoteTotal, type PricedScrap, type QuoteCart } from "@/lib/scrap"
import { buildCustomerMessage } from "../../utils/customer-message"
import { buildTradeSheetPurchaseRows } from "../../utils/trade-sheet"
import { TradeTab } from "./trade-tab"

const trade = vi.hoisted(() => ({ current: {} as Record<string, unknown> }))

vi.mock("@/hooks/use-trade-tools.hook", () => ({ MELT_CATEGORY_OPTIONS: ["24ct", "22ct", "90%", "Silver"], useTradeTools: () => trade.current }))
vi.mock("../../context/pricing-tools-context", () => ({
    TRADE_FIRST_QTY_ID: "trade-first-qty",
    usePricingTools: () => ({ activeMetal: "GOLD", selectedProductIds: [], cardFee: false, tableCopySource: { current: null } }),
}))
vi.mock("../../context/spot-prices-context", () => ({ useSpotPrices: () => ({ displayPrices: {} }) }))
vi.mock("@/api/market-data.api", () => ({ useMarketDataApi: () => ({ recalculate: vi.fn() }) }))
vi.mock("@/api/permissions.api", () => ({ useMyPermissions: () => ({ can: () => true }) }))
vi.mock("@/api/settings.api", () => ({ useMyPreferences: () => ({ prefs: {} }) }))
vi.mock("@/hooks/use-user-preference.hook", () => ({ useUserPreference: (_key: string, initial: unknown) => [initial, vi.fn()] }))
vi.mock("./tool-spot-editor", () => ({ ToolSpotEditor: () => null }))
vi.mock("./stale-spot-guard", () => ({ useStaleSpotGuard: () => ({ guard: (go: () => void) => go(), dialog: null }) }))
vi.mock("./product-picker", () => ({ ProductPicker: () => <button type="button">Gold product</button> }))
vi.mock("./customer-actions", () => ({
    CustomerActions: ({ disabled }: { disabled: boolean }) => (
        <button type="button" disabled={disabled}>
            Send to customer
        </button>
    ),
}))

// Invented figures: two sovereigns bought back at 450.25 each, and 10 g of 22ct the melt call values at 460.55.
const product = { id: 1, name: "Full Sovereign", metalType: "GOLD", sku: "GOLD-SOV", weight: 7.988 }
const sovereigns = { productId: 1, product: product.name, sku: product.sku, weight: 15.976, quantity: 2, percent: 2, unitPrice: 450.25, lineTotal: 900.5 }
const scrapLine = { id: 9, category: "22ct" as const, weight: 10 }
const priced: PricedScrap = { ...scrapLine, metal: "GOLD", spot: 2000, value: 460.55 }
const items = [{ id: 1, metal: "GOLD" as const, productId: 1, quantity: 2, percent: 2 }]
const productCart: QuoteCart = {
    metalType: "GOLD",
    transactionType: "selling",
    spot: 2000,
    spots: [{ metalType: "GOLD", spot: 2000 }],
    lines: [sovereigns],
    totalWeight: 15.976,
    averagePerGram: 56.37,
    totalPrice: 900.5,
}
const quoteCart: QuoteCart = { ...productCart, scrap: [priced] }

const setTrade = (scrap: { priced: PricedScrap[]; error: Error | null; pending: boolean }) => {
    trade.current = {
        transactionType: "selling",
        subTab: "products",
        bootstrap: {},
        items: items.map((item) => ({ ...item, product })),
        products: [product],
        productsByMetal: { GOLD: [product], SILVER: [], PLATINUM: [], PALLADIUM: [] },
        listMetals: ["GOLD"],
        tradeLists: [],
        detachedSpots: [],
        spots: { GOLD: 2000 },
        cartResult: productCart,
        cartsByMetal: {},
        scrapLines: [scrapLine],
        scrap: { filled: [scrapLine], ...scrap },
        quoteCart: scrap.priced.length ? quoteCart : undefined,
        heldScrap: 0,
    }
}

beforeEach(() => {
    window.matchMedia = () => ({ matches: false }) as MediaQueryList
    setTrade({ priced: [priced], error: null, pending: false })
})
afterEach(() => {
    preview.v05 = false
    cleanup()
})

const show = () =>
    render(
        <TooltipProvider>
            <TradeTab />
        </TooltipProvider>,
    )
const total = () => screen.getByText("Total buyback to customer").parentElement!.textContent
const list = { metal: "GOLD" as const, side: "selling" as const, spot: 2000, items: [], scrap: [{ category: "22ct" as const, weight: 10 }] }
const draft = { text: "", corrections: {}, ticks: {}, status: null, tasks: [] }
const catalogue = { pricing: [] }

describe("switch off (preview.v05)", () => {
    it("ignores a held scrap line: no row, no button, the product total", () => {
        show()
        expect(screen.queryByRole("button", { name: "Add scrap or melt" })).toBeNull()
        expect(screen.queryByText("Scrap 22ct 10g")).toBeNull()
        expect(total()).toContain("901")
    })

    it("leaves scrap a note already holds where it is, and takes none from a list", () => {
        expect(appendTradeList(draft, list, catalogue, new Date()).corrections).not.toHaveProperty("scrap:0")
        const held = correctItem({ "scrap:0": JSON.stringify(list.scrap[0]) }, "a", { quantity: 1 })
        expect(held["scrap:0"]).toBeTruthy()
        expect(readNote("", held, catalogue, new Date()).products).toEqual([])
    })
})

describe("switch on (preview.v05)", () => {
    beforeEach(() => {
        preview.v05 = true
    })

    it("shows the line, its value and one total", () => {
        show()
        expect(screen.getByRole("button", { name: "Add scrap or melt" })).toBeTruthy()
        expect(screen.getByText("Scrap 22ct 10g")).toBeTruthy()
        // 900.50 + 460.55 = 1361.05
        expect(total()).toContain("1,361")
    })

    it("never totals or sends while the scrap line has no price", () => {
        setTrade({ priced: [], error: null, pending: true })
        show()
        expect(total()).toContain("-")
        expect(screen.getByText("Pricing...")).toBeTruthy()
    })

    it("says when the melt price failed, and blocks sending", () => {
        setTrade({ priced: [], error: new Error("boom"), pending: false })
        show()
        expect(total()).not.toContain("901")
        expect(screen.getByText("Not priced")).toBeTruthy()
        expect(screen.getByRole<HTMLButtonElement>("button", { name: "Send to customer" }).disabled).toBe(true)
    })

    it("adds products and scrap to the cent", () => {
        const second = { ...priced, id: 10, value: 0.1 }
        expect(quoteTotal(items, productCart, [scrapLine, second], [priced, second])).toBe(1361.15)
        expect(quoteTotal(items, productCart, [scrapLine], [])).toBeUndefined()
        expect(quoteTotal(items, productCart, [], [])).toBe(900.5)
        expect(quoteTotal([], undefined, [scrapLine], [priced])).toBe(460.55)
    })

    it("puts the scrap line and the same total in the message", () => {
        const { text } = buildCustomerMessage({ channel: "whatsapp", transactionType: "selling", inStock: true, cart: quoteCart })
        expect(text).toContain("* Scrap 22ct 10g: *€461*")
        expect(text).toContain("Total buyback: *€1,361*")
        const email = buildCustomerMessage({ channel: "email", transactionType: "selling", inStock: true, cart: quoteCart })
        expect(email.text).toContain("Total buyback: €1,361")
        expect(email.html).toContain("Scrap 22ct 10g")
    })

    it("leaves scrap out of a Price message", () => {
        const { text } = buildCustomerMessage({ channel: "whatsapp", transactionType: "buying", inStock: true, cart: quoteCart })
        expect(text).not.toContain("Scrap")
        expect(text).not.toContain("Total")
    })

    it("writes one purchase row: quantity 1, the line's value to the cent", () => {
        const line = { productId: 0, sku: "", product: "Scrap 22ct 10g", weight: 10, quantity: 1, percent: 0, unitPrice: 460.55, lineTotal: 460.55 }
        const cells = buildTradeSheetPurchaseRows({ metalType: "GOLD", spot: 2000, lines: [line] }).split("\t")
        expect([cells[3], cells[4], cells[5], cells[8]]).toEqual(["1", "Scrap 22ct 10g", "2000", "460.55"])
    })

    it("sends a list of scrap alone to the Notebook and keeps its lines", () => {
        expect(tradeListSchema.safeParse(list).success).toBe(true)
        expect(tradeListSchema.safeParse({ ...list, scrap: [] }).success).toBe(false)
        const once = appendTradeList(draft, list, catalogue, new Date())
        const twice = appendTradeList({ ...draft, ...once }, list, catalogue, new Date())
        expect(readNoteScrap(twice.corrections!)).toMatchObject([
            { key: "scrap:0", category: "22ct", weight: 10 },
            { key: "scrap:1", category: "22ct", weight: 10 },
        ])
    })
})
