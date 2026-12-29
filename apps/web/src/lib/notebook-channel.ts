import { z } from "zod"
import { MetalTypeEnum, TradeTransactionTypeEnum } from "@goldilocks/shared-types"
import { scrapItemSchema } from "./scrap"

/**
 * Talk between the dashboard and the /notebook window, in the same browser.
 * The notebook only ever reads a spot; nothing here writes to a card spot.
 */

const CHANNEL = "goldilocks-notebook"
/** How long to wait for dashboard tabs to answer, or for the other side to acknowledge. */
const WAIT_MS = 300

export const tradeListSchema = z.object({
    metal: MetalTypeEnum,
    /** "buying" is Price (customer buys from us), "selling" is Buyback. */
    side: TradeTransactionTypeEnum,
    /** The spot quoted from: live, frozen or typed. */
    spot: z.number().positive(),
    items: z
        .array(
            z.object({
                productId: z.number().int().positive(),
                productName: z.string(),
                quantity: z.number().int().positive(),
                percent: z.number(),
            }),
        )
        .max(100),
    /** The "+2%" card/cash fee is on. */
    cardFee: z.boolean().optional(),
    /** Scrap lines (v05): a list may hold these alone. */
    scrap: z.array(scrapItemSchema).max(100).optional(),
    /** The spot is the live one, so the Trade tool keeps following the card instead of pinning it. */
    liveSpot: z.boolean().optional(),
}).refine((list) => list.items.length > 0 || (list.scrap?.length ?? 0) > 0, "A list needs a line")
export type TradeList = z.infer<typeof tradeListSchema>

const id = z.string().min(1)
export const notebookMessageSchema = z.discriminatedUnion("type", [
    // notebook -> all dashboards, then each dashboard answers
    z.object({ type: z.literal("who"), requestId: id }),
    z.object({ type: z.literal("here"), requestId: id, dashboardId: id, lastUsedAt: z.number() }),
    // notebook -> one dashboard
    z.object({ type: z.literal("import-request"), requestId: id, to: id }),
    z.object({ type: z.literal("import-response"), requestId: id, list: tradeListSchema.nullable() }),
    z.object({ type: z.literal("open-in-trade"), requestId: id, to: id, list: tradeListSchema }),
    // dashboard -> notebook
    z.object({ type: z.literal("trade-send"), requestId: id, list: tradeListSchema }),
    z.object({ type: z.literal("ack"), requestId: id }),
])
export type NotebookMessage = z.infer<typeof notebookMessageSchema>

function listen(channel: BroadcastChannel, onMessage: (message: NotebookMessage) => void) {
    channel.addEventListener("message", (event: MessageEvent) => {
        const parsed = notebookMessageSchema.safeParse(event.data)
        if (parsed.success) onMessage(parsed.data)
    })
}

const post = (channel: BroadcastChannel, message: NotebookMessage) => channel.postMessage(message)
// randomUUID needs a secure context, and an old browser may lack either: the dashboard must still load.
const newId = () => globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2)
const supported = () => typeof BroadcastChannel !== "undefined"

/** Posts a message and resolves with the first matching reply, or null after the wait. */
function ask<T>(channel: BroadcastChannel, message: NotebookMessage, pick: (reply: NotebookMessage) => T | undefined) {
    return new Promise<T | null>((resolve) => {
        const timer = setTimeout(() => resolve(null), WAIT_MS)
        listen(channel, (reply) => {
            const value = pick(reply)
            if (value === undefined) return
            clearTimeout(timer)
            resolve(value)
        })
        post(channel, message)
    })
}

/** The dashboard tab that was used last, or null when none is open. */
function findDashboard(channel: BroadcastChannel): Promise<string | null> {
    const requestId = newId()
    return new Promise((resolve) => {
        let best: { dashboardId: string; lastUsedAt: number } | null = null
        listen(channel, (reply) => {
            if (reply.type !== "here" || reply.requestId !== requestId) return
            if (!best || reply.lastUsedAt > best.lastUsedAt) best = reply
        })
        setTimeout(() => resolve(best?.dashboardId ?? null), WAIT_MS)
        post(channel, { type: "who", requestId })
    })
}

async function withChannel<T>(fallback: T, run: (channel: BroadcastChannel) => Promise<T>): Promise<T> {
    if (!supported()) return fallback
    const channel = new BroadcastChannel(CHANNEL)
    try {
        return await run(channel)
    } finally {
        channel.close()
    }
}

/** Notebook side: "Import from Trade tool". `list` is null when the Trade tool holds nothing for the metal on screen. */
export function requestTradeList(): Promise<{ status: "no-dashboard" } | { status: "ok"; list: TradeList | null }> {
    return withChannel<Awaited<ReturnType<typeof requestTradeList>>>({ status: "no-dashboard" }, async (channel) => {
        const to = await findDashboard(channel)
        if (!to) return { status: "no-dashboard" }
        const requestId = newId()
        const reply = await ask(channel, { type: "import-request", requestId, to }, (m) =>
            m.type === "import-response" && m.requestId === requestId ? m : undefined,
        )
        return reply ? { status: "ok", list: reply.list } : { status: "no-dashboard" }
    })
}

/** Notebook side: "Open in Trade tool". False when no dashboard took it. */
export function openInTradeTool(list: TradeList): Promise<boolean> {
    return withChannel(false, async (channel) => {
        const to = await findDashboard(channel)
        if (!to) return false
        const requestId = newId()
        const ok = await ask(channel, { type: "open-in-trade", requestId, to, list }, (m) =>
            m.type === "ack" && m.requestId === requestId ? true : undefined,
        )
        return ok === true
    })
}

/** Dashboard side: "Send to notebook". False when no notebook window is listening. */
export function sendToNotebook(list: TradeList): Promise<boolean> {
    return withChannel(false, async (channel) => {
        const requestId = newId()
        const ok = await ask(channel, { type: "trade-send", requestId, list }, (m) =>
            m.type === "ack" && m.requestId === requestId ? true : undefined,
        )
        return ok === true
    })
}

/** Notebook side: receives "Send to notebook". Returns the unsubscribe. */
export function onTradeListSent(handle: (list: TradeList) => void): () => void {
    if (!supported()) return () => {}
    const channel = new BroadcastChannel(CHANNEL)
    listen(channel, (message) => {
        if (message.type !== "trade-send") return
        post(channel, { type: "ack", requestId: message.requestId })
        handle(message.list)
    })
    return () => channel.close()
}

/** Dashboard side: answers the notebook. Returns the unsubscribe. */
export function serveNotebook(handlers: {
    /** When this tab was last used; with several tabs the latest one answers. */
    lastUsedAt: () => number
    getTradeList: () => TradeList | null
    openTradeList: (list: TradeList) => void
}): () => void {
    if (!supported()) return () => {}
    const dashboardId = newId()
    const channel = new BroadcastChannel(CHANNEL)
    listen(channel, (message) => {
        if (message.type === "who") {
            post(channel, { type: "here", requestId: message.requestId, dashboardId, lastUsedAt: handlers.lastUsedAt() })
        } else if (message.type === "import-request" && message.to === dashboardId) {
            const list = tradeListSchema.nullable().safeParse(handlers.getTradeList())
            post(channel, { type: "import-response", requestId: message.requestId, list: list.success ? list.data : null })
        } else if (message.type === "open-in-trade" && message.to === dashboardId) {
            handlers.openTradeList(message.list)
            post(channel, { type: "ack", requestId: message.requestId })
        }
    })
    return () => channel.close()
}
