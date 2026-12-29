import type { BrowserContext } from "@playwright/test"
import type { NotebookNote, NotebookQuote, NotebookTodayResponse } from "@goldilocks/shared-types"

/**
 * The API the Notebook and the Trade tool talk to, held in memory. Every name, number and price here is invented.
 */

const SPOT = 2000
const now = () => new Date().toISOString()

const product = (id: number, sku: string, name: string, category: "BAR" | "COIN", weight: number) => ({
    id,
    sku,
    name,
    metalType: "GOLD" as const,
    weight,
    spotPrice: SPOT,
    spreadBuy: 0.02,
    spreadSell: 0.035,
    vatRate: 0,
    category,
    description: "",
    marketValue: SPOT,
    priceSell: 2070,
    priceSellVatExcl: 2070,
    priceBuy: 1960,
    stock: 5,
    isActive: true,
    updatedAt: now(),
    createdAt: now(),
})
const PRODUCTS = [
    product(1, "GOLD-1OZ-BAR", "1oz Gold Bar", "BAR", 31.1035),
    product(2, "GOLD-1OZ-KRUGERRAND-COIN", "1oz Krugerrand", "COIN", 31.1035),
]

export interface MockState {
    notes: NotebookNote[]
    today?: NotebookTodayResponse
    theme: "light" | "dark"
    /** When a saved note says it was written; a test with its own clock must give the same day. */
    createdAt?: string
}

const summary = (n: NotebookNote) => ({
    id: n.id,
    type: n.type,
    status: n.status,
    text: n.text,
    contact: n.contact,
    openTasks: n.tasks.filter((t) => !t.done).length,
    latestQuote: n.quotes[0] ?? null,
    createdAt: n.createdAt,
    updatedAt: n.updatedAt,
})

interface Cart {
    metalType: "GOLD"
    items: { productId: number; quantity: number; percent?: number }[]
    customSpot?: number
}

function price(cart: Cart, side: "buying" | "selling") {
    const spot = cart.customSpot ?? SPOT
    const lines = cart.items.map((item) => {
        const of = PRODUCTS.find((p) => p.id === item.productId)!
        const percent = item.percent ?? 3.5
        const unitPrice = Math.round(spot * (1 + (side === "buying" ? percent : -percent) / 100) * 100) / 100
        return { productId: of.id, product: of.name, sku: of.sku, weight: of.weight, quantity: item.quantity, percent, unitPrice, lineTotal: unitPrice * item.quantity }
    })
    return { spot, lines, total: lines.reduce((sum, l) => sum + l.lineTotal, 0) }
}

export async function mockApi(context: BrowserContext, state: MockState = { notes: [], theme: "light" }) {
    let ids = 100

    await context.addInitScript((theme) => {
        localStorage.setItem("token", "test-token")
        localStorage.setItem("vite-ui-theme", theme)
    }, state.theme)

    await context.route("http://api.invalid/**", async (route) => {
        const request = route.request()
        const path = new URL(request.url()).pathname
        const method = request.method()
        const headers = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" }
        const json = (body: unknown, status = 200) => route.fulfill({ status, headers, json: body })
        if (method === "OPTIONS") return route.fulfill({ status: 204, headers })
        const body = () => request.postDataJSON()
        const noteAt = (id: string) => state.notes.find((n) => n.id === Number(id))!
        let match: RegExpMatchArray | null

        if (path === "/auth/me") {
            return json({ id: "test-user", email: "test@example.com", firstName: "Sam", lastName: "Sample", role: "ADMIN", admin: true, uiSettings: { mode: state.theme, look: null } })
        }
        if (path === "/auth/me/ui-settings") return route.fulfill({ status: 204, headers })
        if (path === "/permissions/me") return json(["page.dashboard", "page.notebook", "page.documents", "feature.stock-levels"])
        if (path === "/settings/me") return json({ tradeSheet: { initials: "SS", branch: "DU" } })
        if (path === "/settings/quote-template") return json({ opening: "", closingNote: "" })
        // No shared percentages changed yet: the figures the app starts with.
        if (path === "/market-mode/adjustments") {
            const gold = { wkdBuy: 0.025, wkdSell: 0.025, volBuy: 0.005, volSell: 0.005, shortageBuyReduction: 0.0075, shortageSellIncrease: 0.01 }
            const silver = { wkdBuy: 0.05, wkdSell: 0.05, volBuy: 0.0125, volSell: 0.0125, shortageBuyReduction: 0.01, shortageSellIncrease: 0.025 }
            const pgm = { wkdBuy: 0.05, wkdSell: 0.05, volBuy: 0.025, volSell: 0.025, shortageBuyReduction: 0, shortageSellIncrease: 0 }
            return json({ groups: { GOLD: gold, SILVER: silver, PGM: pgm }, updatedBy: null, updatedAt: null })
        }
        if (path === "/market-mode") return json({ weekend: false, volatile: false, shortage: false, updatedBy: null, updatedAt: null })
        if (path === "/market-data") {
            const spot = { id: "1", metalType: "GOLD", priceEur: SPOT, priceGbp: 1700, previousClose: SPOT, change: 0, changePercent: 0, source: "test", timestamp: now(), createdAt: now() }
            return json({ spotPrices: [spot], historicSpot: [], products: PRODUCTS, snapshotAt: now(), lastFetchAt: now(), autoRefreshPaused: false, priceWarning: null, degradedMetals: [] })
        }
        if (path === "/market-data/spot-status") return json({ snapshotAt: now(), lastFetchAt: now(), autoRefreshPaused: true, degradedMetals: [] })
        if ((match = path.match(/^\/trade\/(\w+)\/bootstrap$/))) {
            const products = match[1] === "GOLD" ? PRODUCTS.map((p) => ({ id: p.id, sku: p.sku, name: p.name, weight: p.weight, metalType: p.metalType, premiumPct: 3.5, discountPct: 2 })) : []
            return json({ metalType: match[1], spot: SPOT, minSpot: 1500, maxSpot: 2500, products })
        }
        if (path === "/trade/cart") {
            const sent = body()
            const { spot, lines, total } = price(sent, sent.transactionType)
            const totalWeight = lines.reduce((sum, l) => sum + l.weight * l.quantity, 0)
            return json({ metalType: sent.metalType, transactionType: sent.transactionType, spot, lines, totalWeight, averagePerGram: total / totalWeight, totalPrice: total })
        }

        if (path === "/portfolio/build") {
            const sent = body()
            const items = PRODUCTS.map((p, i) => ({ product: p.name, quantity: 2 - i, weight: p.weight, totalWeight: p.weight * (2 - i), unitPrice: 2070, totalValue: 2070 * (2 - i), premium: 3.5, type: i ? "coin" : "bar", isPriority: false }))
            const strategy = (id: string, name: string) => ({
                strategy: { id, name, badge: "Option", description: "An invented option." },
                totalInvested: 6210, unspent: sent.budget - 6210, totalGrams: 93.31, averagePerGram: 66.55, averagePremium: 3.5, pieces: 3,
                largestPositionPercent: 67, flexibilityScore: 60, priorityQuantity: 0, priorityShare: 0, items,
            })
            return json({ metalType: sent.metalType, budget: sent.budget, productType: sent.productType, priorityProductId: null, priorityStrength: sent.priorityStrength,
                results: [strategy("maximum", "Maximum"), strategy("balanced", "Balanced"), strategy("flexible", "Flexible")] })
        }
        if (path === "/portfolio/profit-analysis") {
            const sent = body()
            return json({ product: "1oz Gold Bar", productMultiplier: 1, purchaseSpot: sent.purchaseSpot, purchasePremium: sent.purchasePremium, purchasePrice: 2070,
                currentSpot: sent.currentSpot, currentDiscount: sent.currentDiscount, currentBuybackValue: 1960, profit: -110, profitPercent: -5.3,
                requiredSpot: 2112, requiredPrice: 2070, targetProfit: sent.targetProfit, targetReturn: 0 })
        }

        if (path === "/notebook/notes" && method === "POST") {
            const sent = body()
            const id = ++ids
            const note: NotebookNote = {
                id,
                type: sent.type ?? "note",
                status: sent.status ?? "open",
                text: sent.text ?? "",
                corrections: sent.corrections ?? {},
                contact: sent.contact ? { id, customerId: null, name: null, email: null, phone: null, ...sent.contact } : null,
                customer: null,
                tasks: (sent.tasks ?? []).map((t: object) => ({ id: ++ids, done: false, dueAt: null, ...t })),
                quotes: [],
                createdAt: state.createdAt ?? now(),
                updatedAt: now(),
            }
            state.notes.push(note)
            return json(note, 201)
        }
        if (path === "/notebook/notes/search") return json({ total: state.notes.length, rows: state.notes.map(summary).reverse() })
        if ((match = path.match(/^\/notebook\/notes\/(\d+)$/))) {
            const note = noteAt(match[1]!)
            if (method === "PATCH") {
                const { contact, tasks, contactId: _c, customerId: _u, ...sent } = body()
                Object.assign(note, sent, { updatedAt: now() })
                if (contact !== undefined) note.contact = contact && { id: note.id, customerId: null, name: null, email: null, phone: null, ...contact }
                if (tasks) note.tasks = tasks.map((t: object) => ({ id: ++ids, ...t }))
            }
            return json(note)
        }
        if ((match = path.match(/^\/notebook\/notes\/(\d+)\/quotes$/))) {
            const note = noteAt(match[1]!)
            const sent = body()
            const lines = (sent.carts as Cart[]).flatMap((cart) => {
                const priced = price(cart, sent.side)
                return priced.lines.map((l) => ({ ...l, metalType: cart.metalType, spot: priced.spot }))
            })
            const quote: NotebookQuote = { id: ++ids, noteId: note.id, version: note.quotes.length + 1, side: sent.side, total: lines.reduce((s, l) => s + l.lineTotal, 0), createdAt: now(), sentAt: null, lines }
            note.quotes.unshift(quote)
            return json(quote, 201)
        }
        if ((match = path.match(/^\/notebook\/quotes\/(\d+)\/sent$/))) {
            const quote = state.notes.flatMap((n) => n.quotes).find((q) => q.id === Number(match![1]))!
            quote.sentAt = now()
            return json(quote)
        }
        if (path === "/notebook/today") return json(state.today ?? { tasks: [], collections: [], waitingQuotes: [] })
        if (path === "/notebook/quotes/close-paid") return json({ noteIds: [] })
        if (path === "/notebook/stock") {
            const levels = (body().productIds as number[]).map((productId) => ({ productId, here: 4, total: 9, state: "IN" }))
            return json({ branch: { code: "DUB", name: "Dublin" }, levels })
        }
        if (path === "/notebook/targets") {
            const note = state.notes.find((n) => /drops below/.test(n.text))
            return json(note ? [{ noteId: note.id, contactName: note.contact?.name ?? null, metalType: "GOLD", direction: "below", price: 1950, spot: SPOT, spotAt: now(), reached: false }] : [])
        }
        if (path === "/notebook/requested") return json([{ productId: 2, product: "1oz Krugerrand", notes: 2, quantity: 7, noteId: state.notes[0]?.id ?? 1, lastAsked: now() }])
        if (path === "/notebook/contacts/lookup" || path === "/notebook/customers/lookup") return json([])
        // Anything else the dashboard asks for is not part of these journeys.
        return json({ message: "Not mocked" }, 404)
    })
    return state
}
