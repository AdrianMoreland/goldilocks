import { afterEach, describe, expect, it, vi } from "vitest"
import {
    onTradeListSent,
    openInTradeTool,
    requestTradeList,
    sendToNotebook,
    serveNotebook,
    type TradeList,
} from "./notebook-channel"

const list: TradeList = {
    metal: "GOLD",
    side: "selling",
    spot: 3421.5,
    items: [{ productId: 7, productName: "1oz Gold Bar", quantity: 3, percent: 3.5 }],
}

const open: (() => void)[] = []
afterEach(() => open.splice(0).forEach((close) => close()))

function dashboard(lastUsedAt: number, held: TradeList | null = list) {
    const openTradeList = vi.fn()
    open.push(serveNotebook({ lastUsedAt: () => lastUsedAt, getTradeList: () => held, openTradeList }))
    return openTradeList
}

describe("notebook channel", () => {
    it("says so when no dashboard is open", async () => {
        expect(await requestTradeList()).toEqual({ status: "no-dashboard" })
        expect(await openInTradeTool(list)).toBe(false)
    })

    it("imports the list with its side and spot", async () => {
        dashboard(1)
        expect(await requestTradeList()).toEqual({ status: "ok", list })
    })

    it("answers with no list when the Trade tool holds nothing", async () => {
        dashboard(1, null)
        expect(await requestTradeList()).toEqual({ status: "ok", list: null })
    })

    it("uses the dashboard tab used last, and only that one", async () => {
        const older = dashboard(10, { ...list, spot: 1 })
        const newer = dashboard(20, { ...list, spot: 2 })
        expect(await requestTradeList()).toMatchObject({ list: { spot: 2 } })
        expect(await openInTradeTool(list)).toBe(true)
        expect(newer).toHaveBeenCalledExactlyOnceWith(list)
        expect(older).not.toHaveBeenCalled()
    })

    it("delivers Send to notebook only when a notebook is listening", async () => {
        expect(await sendToNotebook(list)).toBe(false)
        const received = vi.fn()
        open.push(onTradeListSent(received))
        expect(await sendToNotebook(list)).toBe(true)
        expect(received).toHaveBeenCalledExactlyOnceWith(list)
    })

    it("does nothing, without throwing, in a browser with no BroadcastChannel", async () => {
        vi.stubGlobal("BroadcastChannel", undefined)
        dashboard(1)
        open.push(onTradeListSent(vi.fn()))
        expect(await requestTradeList()).toEqual({ status: "no-dashboard" })
        expect(await openInTradeTool(list)).toBe(false)
        expect(await sendToNotebook(list)).toBe(false)
        vi.unstubAllGlobals()
    })

    it("ignores messages that do not match the schema", async () => {
        const received = vi.fn()
        open.push(onTradeListSent(received))
        const raw = new BroadcastChannel("goldilocks-notebook")
        raw.postMessage({ type: "trade-send", requestId: "a", list: { ...list, spot: -1 } })
        raw.postMessage("junk")
        await new Promise((resolve) => setTimeout(resolve, 50))
        raw.close()
        expect(received).not.toHaveBeenCalled()
    })
})
