// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { TooltipProvider } from "@/components/ui/tooltip"
import { preview } from "@/config/features"
import type { ListCart } from "@/lib/trade-list"
import { CustomerActions } from "./customer-actions"

const state = vi.hoisted(() => ({
    defaultChannel: null as "whatsapp" | "email" | null,
    permissions: ["page.notebook"] as string[],
    create: vi.fn((_body: unknown) => Promise.resolve({})),
    /** Set to hold the company wording back until the test lets it through. */
    holdTemplate: null as null | Promise<void>,
}))

vi.mock("@/contexts/auth-context", () => ({ useAuth: () => ({ user: { id: "u1", firstName: "Sam" } }) }))
vi.mock("@/api/settings.api", () => {
    const quoteTemplate = async () => {
        await state.holdTemplate
        return { opening: "Good day, {name} here.", closingNote: "Quoted from the {spot_time} price." }
    }
    return {
        useSettingsApi: () => ({ quoteTemplate }),
        useMyPreferences: () => ({ prefs: { quote: { signOff: "Thanks,\nSam", defaultChannel: state.defaultChannel } } }),
    }
})
vi.mock("@/api/permissions.api", () => ({ useMyPermissions: () => ({ can: (p: string) => state.permissions.includes(p) }) }))
vi.mock("@/api/notebook.api", () => ({ useNotebookApi: () => ({ create: state.create }) }))
vi.mock("@/lib/activity", () => ({ trackAction: vi.fn() }))
vi.mock("../../context/spot-prices-context", () => ({ useSpotPrices: () => ({ snapshotAt: new Date(2026, 2, 2, 10, 15).toISOString() }) }))

const line = (product: string, quantity: number, unitPrice: number, percent: number) => ({
    productId: 1, product, sku: "S", weight: 31.1, quantity, percent, unitPrice, lineTotal: unitPrice * quantity,
})
const cartOf = (transactionType: "buying" | "selling", unit: number): ListCart => ({
    metalType: "GOLD",
    transactionType,
    spot: 3600,
    spots: [{ metalType: "GOLD", spot: 3600 }],
    lines: [line("1oz Gold Bar", 1, unit, 5.5), line("1oz Krugerrand", 2, unit + 10, 6)],
    totalWeight: 93.3,
    averagePerGram: 40,
    totalPrice: unit * 3 + 20,
})
const PRICE = cartOf("buying", 3800)
const BUYBACK = cartOf("selling", 3500)

let copied: { text: string; html?: string } | null = null
class FakeClipboardItem {
    items: Record<string, Blob>
    constructor(items: Record<string, Blob>) {
        this.items = items
    }
}
const read = (blob: Blob) =>
    new Promise<string>((resolve) => {
        const reader = new FileReader()
        reader.onload = () => resolve(reader.result as string)
        reader.readAsText(blob)
    })

beforeEach(() => {
    copied = null
    localStorage.clear()
    state.defaultChannel = null
    state.permissions = ["page.notebook"]
    state.create.mockClear()
    state.holdTemplate = null
    window.matchMedia = () => ({ matches: false }) as MediaQueryList
    vi.stubGlobal("ClipboardItem", FakeClipboardItem)
    Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: {
            writeText: async (text: string) => {
                copied = { text }
            },
            write: async ([item]: FakeClipboardItem[]) => {
                copied = { text: await read(item!.items["text/plain"]!), html: await read(item!.items["text/html"]!) }
            },
        },
    })
})
afterEach(() => {
    preview.v11 = false
    cleanup()
    vi.unstubAllGlobals()
})

type Props = Partial<Parameters<typeof CustomerActions>[0]>

function show(side: "buying" | "selling" = "buying", props: Props = {}) {
    const onCopy = vi.fn()
    const onCopyTradeSheet = vi.fn()
    const client = new QueryClient()
    const ui = (extra: Props) => (
        <QueryClientProvider client={client}>
            <TooltipProvider>
                <CustomerActions
                    cart={side === "buying" ? PRICE : BUYBACK}
                    transactionType={side}
                    fetchOtherSide={() => Promise.resolve(side === "buying" ? BUYBACK : PRICE)}
                    pending={false}
                    disabled={false}
                    tradeSheetMetals={["GOLD"]}
                    onCopy={onCopy}
                    onCopyTradeSheet={onCopyTradeSheet}
                    {...props}
                    {...extra}
                />
            </TooltipProvider>
        </QueryClientProvider>
    )
    const view = render(ui({}))
    return { onCopy, onCopyTradeSheet, rerender: (extra: Props) => view.rerender(ui(extra)), client }
}

const click = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }))
/** Both screens fill the company wording once it has loaded. */
const loaded = (client: QueryClient) => waitFor(() => expect(client.isFetching()).toBe(0))

interface Choice {
    channel: "whatsapp" | "email"
    side: "buying" | "selling"
    inStock: boolean
    both: boolean
}

async function copyOld({ channel, side, inStock, both }: Choice) {
    preview.v11 = false
    const { client } = show(side)
    await loaded(client)
    click("Message customer")
    click(channel === "whatsapp" ? /^WhatsApp/ : /^Email/)
    if (side === "buying") click(inStock ? /^In stock/ : /^Not in stock/)
    click(both ? /Both sides/ : side === "buying" ? /^Price only/ : /^Buyback only/)
    await waitFor(() => expect(copied).not.toBeNull())
    const result = copied!
    cleanup()
    copied = null
    return result
}

async function chooseInWindow({ channel, side, inStock, both }: Choice) {
    preview.v11 = true
    const { client } = show(side)
    click("Send to customer")
    await loaded(client)
    click(channel === "whatsapp" ? "WhatsApp" : "Email")
    if (side === "buying") click(inStock ? "In stock" : "Not in stock")
    if (both) click(side === "buying" ? "Price and Buyback" : "Buyback and Price")
    await waitFor(() => expect(screen.queryByRole("status")).toBeNull())
}

const CHOICES: Choice[] = (["whatsapp", "email"] as const).flatMap((channel) =>
    (["buying", "selling"] as const).flatMap((side) =>
        (side === "buying" ? [true, false] : [true]).flatMap((inStock) => [false, true].map((both) => ({ channel, side, inStock, both }))),
    ),
)

describe("switch off", () => {
    it("shows the two buttons as before and no window", () => {
        show()
        expect(screen.getByRole("button", { name: "Easy Copy" })).toBeTruthy()
        expect(screen.getByRole("button", { name: "Message customer" })).toBeTruthy()
        expect(screen.queryByRole("button", { name: "Send to customer" })).toBeNull()
    })
})

describe("switch on: the Send to customer window", () => {
    beforeEach(() => {
        preview.v11 = true
    })

    it("replaces the two buttons with one", () => {
        show()
        expect(screen.getByRole("button", { name: "Send to customer" })).toBeTruthy()
        expect(screen.queryByRole("button", { name: "Easy Copy" })).toBeNull()
        expect(screen.queryByRole("button", { name: "Message customer" })).toBeNull()
    })

    it.each(CHOICES)("copies the same as before: $channel $side stock=$inStock both=$both", async (choice) => {
        const before = await copyOld(choice)
        await chooseInWindow(choice)
        const region = screen.getByRole("region", { name: "Message preview" })
        const shown = choice.channel === "email" ? region.firstElementChild!.innerHTML : region.textContent
        click("Copy message")
        await waitFor(() => expect(copied).not.toBeNull())
        expect(copied).toEqual(before)
        // What was on screen is what was copied (the DOM rewrites the HTML, so compare it parsed).
        const parsed = document.createElement("div")
        parsed.innerHTML = copied!.html ?? ""
        expect(shown).toBe(choice.channel === "email" ? parsed.innerHTML : copied!.text)
        expect(copied!.text).toMatchSnapshot()
    })

    it("asks about stock before there is anything to copy", () => {
        show()
        click("Send to customer")
        expect(screen.getByRole("status").textContent).toContain("Choose In stock or Not in stock")
        expect((screen.getByRole("button", { name: "Copy message" }) as HTMLButtonElement).disabled).toBe(true)
    })

    it("copies nothing while still repricing", () => {
        show("selling", { pending: true })
        click("Send to customer")
        expect(screen.getByRole("status").textContent).toContain("Still repricing")
        click("Copy message")
        expect(copied).toBeNull()
    })

    it("opens only after the old-price check says so", () => {
        const beforeOpen = vi.fn()
        show("buying", { beforeOpen })
        click("Send to customer")
        expect(screen.queryByRole("dialog")).toBeNull()
        expect(beforeOpen).toHaveBeenCalledOnce()
    })

    it("uses the typed name in the text only, and saves no name with the follow-up", async () => {
        const { client } = show("selling")
        click("Send to customer")
        await loaded(client)
        fireEvent.change(screen.getByLabelText(/Customer name/), { target: { value: "Jane Testwoman" } })
        fireEvent.click(screen.getByRole("checkbox"))
        click("Copy message")
        await waitFor(() => expect(state.create).toHaveBeenCalledOnce())
        expect(copied!.text).toContain("Jane Testwoman")
        expect(JSON.stringify(state.create.mock.calls[0]![0])).not.toContain("Jane")
        expect(JSON.stringify(localStorage)).not.toContain("Jane")
    })

    it("offers no follow-up without the notebook", () => {
        state.permissions = []
        show("selling")
        click("Send to customer")
        expect(screen.queryByRole("checkbox")).toBeNull()
    })

    it("remembers the last channel, but a default from Settings wins", async () => {
        const { client } = show("selling")
        click("Send to customer")
        await loaded(client)
        click("Email")
        click("Copy message")
        await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
        click("Send to customer")
        expect(screen.getByRole("button", { name: "Email" }).getAttribute("aria-pressed")).toBe("true")

        cleanup()
        state.defaultChannel = "whatsapp"
        show("selling")
        click("Send to customer")
        expect(screen.getByRole("button", { name: "WhatsApp" }).getAttribute("aria-pressed")).toBe("true")
    })

    it("keeps the table and trade sheet copies under More ways to copy", () => {
        const { onCopy, onCopyTradeSheet } = show()
        click("Send to customer")
        expect(screen.queryByRole("button", { name: /Trade sheet/ })).toBeNull()
        click("More ways to copy")
        click(/^Price and Buyback.*Both sides/)
        expect(onCopy).toHaveBeenCalledWith({ price: true, buyback: true })
        click("Send to customer")
        click("More ways to copy")
        fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: /Trade sheet/ }))
        expect(onCopyTradeSheet).toHaveBeenCalledWith("GOLD")
    })

    const bothPrices = async (fetchOtherSide: () => Promise<ListCart>) => {
        const view = show("buying", { fetchOtherSide })
        click("Send to customer")
        await loaded(view.client)
        click("In stock")
        click("Price and Buyback")
        await waitFor(() => expect(screen.getByRole("region", { name: "Message preview" }).textContent).toContain("3,500"))
        return view
    }
    const shownText = () => screen.getByRole("region", { name: "Message preview" }).textContent

    it("prices the other side again when the click happens, and shows the new figures before copying them", async () => {
        let other = BUYBACK
        await bothPrices(() => Promise.resolve(other))
        other = cartOf("selling", 3400)

        click("Copy message")
        await waitFor(() => expect(shownText()).toContain("3,400"))
        expect(copied).toBeNull()

        click("Copy message")
        await waitFor(() => expect(copied).not.toBeNull())
        expect(copied!.text).toContain("3,400")
        expect(copied!.text).not.toContain("3,500")
    })

    it("refreshes the preview when the other side's pricing changes under the same list", async () => {
        const view = await bothPrices(() => Promise.resolve(BUYBACK))
        view.rerender({ fetchOtherSide: () => Promise.resolve(cartOf("selling", 3400)) })
        await waitFor(() => expect(shownText()).toContain("3,400"))
        expect(shownText()).not.toContain("3,500")
    })

    it("cannot copy before the company wording has loaded", async () => {
        let release = () => {}
        state.holdTemplate = new Promise<void>((resolve) => {
            release = resolve
        })
        show("selling")
        click("Send to customer")
        expect((screen.getByRole("button", { name: "Copy message" }) as HTMLButtonElement).disabled).toBe(true)
        click("Copy message")
        expect(copied).toBeNull()

        release()
        await waitFor(() => expect(shownText()).toContain("Good day, Sam here."))
        click("Copy message")
        await waitFor(() => expect(copied).not.toBeNull())
        expect(copied!.text).toContain("Good day, Sam here.")
        expect(copied!.text).toContain("Quoted from the 10:15 price.")
    })
})
