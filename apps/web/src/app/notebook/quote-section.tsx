import * as React from "react"
import { useQuery } from "@tanstack/react-query"
import {
    CARD_FEE_PERCENT,
    isCashOverThreshold,
    renderQuoteText,
    type MetalType,
    type NotebookQuote,
    type ParsedNote,
} from "@goldilocks/shared-types"
import { useNotebookApi } from "@/api/notebook.api"
import { useMarketModeApi } from "@/api/market-mode.api"
import { useMyPreferences, useSettingsApi } from "@/api/settings.api"
import { Button } from "@/components/ui/button"
import { features, preview } from "@/config/features"
import { useAuth } from "@/contexts/auth-context"
import { useMarketData } from "@/hooks/use-market-data.hook"
import { feeQuote } from "@/lib/card-fee"
import { openInTradeTool, requestTradeList } from "@/lib/notebook-channel"
import { queryKeys } from "@/lib/query-keys"
import { PricingSettingsProvider, usePricingSettings } from "../dashboard/context/pricing-settings-context"
import { buildCustomerMessage, type MessageChannel } from "../dashboard/utils/customer-message"
import { formatPrice, formatSpot } from "../dashboard/utils/formatters"
import { buildTradeSheetPurchaseRows, buildTradeSheetRows } from "../dashboard/utils/trade-sheet"
import { controlClass } from "./card-fields"
import { readNoteScrap } from "./note-scrap"
import { scrapMetal, scrapName } from "@/lib/scrap"
import { appendTradeList, sideWarning } from "./import-list"
import { catalogueFrom } from "./note-model"
import type { NoteSession } from "./note-session"
import {
    CARD_FEE_KEY,
    cartOf,
    cartsFrom,
    contactDetails,
    copyWarning,
    liveSpotBehind,
    METAL_NAMES,
    quoteMatches,
    quotedSpots,
    quoteMetals,
    sideOf,
    spotKey,
    tradeListOf,
    typedSpot,
} from "./quote-model"

const when = (iso: string) => {
    const at = new Date(iso)
    const time = at.toLocaleTimeString("en-IE", { hour: "2-digit", minute: "2-digit" })
    return at.toDateString() === new Date().toDateString() ? time : `${at.toLocaleDateString("en-IE", { day: "numeric", month: "short" })} ${time}`
}

/** The clipboard of the window the button is in; the main window's refuses without focus. */
const clipboardOf = (element: Element) => (element.ownerDocument.defaultView ?? window).navigator.clipboard

type QuoteProps = { session: NoteSession; parsed: ParsedNote }

/** The notebook is outside the dashboard, so it brings the Trade tool's pricing settings with it. */
export function QuoteSection(props: QuoteProps) {
    return (
        <PricingSettingsProvider>
            <Quotes {...props} />
        </PricingSettingsProvider>
    )
}

/**
 * Prices and saved quotes for the note's products. Messages show inline: toasts would open in the wrong window when
 * the notebook floats.
 */
function Quotes({ session, parsed }: QuoteProps) {
    const state = React.useSyncExternalStore(session.subscribe, session.getState)
    const api = useNotebookApi()
    const settingsApi = useSettingsApi()
    const { prefs } = useMyPreferences()
    const { user } = useAuth()
    const { getAdjustmentDelta, adjustmentsReady, adjustmentsUnavailable } = usePricingSettings()
    const marketModeApi = useMarketModeApi()
    // Same cache entry as the pricing settings': no price is worked out before the market mode is known.
    const marketMode = useQuery({ queryKey: queryKeys.marketMode, queryFn: marketModeApi.getMarketMode })
    const { products, spotPrices, freshness, snapshotAt } = useMarketData({ quiet: true, silentErrors: true })
    const template = useQuery({
        queryKey: queryKeys.settings.quoteTemplate,
        queryFn: settingsApi.quoteTemplate,
        enabled: features.redesign,
        staleTime: 5 * 60_000,
    })
    const [message, setMessage] = React.useState("")
    const [busy, setBusy] = React.useState(false)
    const [askOldSpot, setAskOldSpot] = React.useState<"price" | "reprice" | null>(null)
    const [heldCopy, setHeldCopy] = React.useState<{ why: string; copy: (element: Element) => void } | null>(null)
    const [inStock, setInStock] = React.useState(false)

    if (parsed.type === "task") return null

    const { corrections } = state.draft
    const side = sideOf(parsed)
    const modeOn = Boolean(marketMode.data && (marketMode.data.weekend || marketMode.data.volatile || marketMode.data.shortage))
    // With a mode on, the standard percentages may not be the shared ones, and nothing here would say so.
    const carts = modeOn && adjustmentsUnavailable
        ? "Could not load the market mode percentages, so this cannot be priced. Reload and try again."
        : marketMode.data && adjustmentsReady
        ? cartsFrom(parsed, products, corrections, getAdjustmentDelta)
        : marketMode.isError
          ? "Could not load the market mode, so this cannot be priced. Reload and try again."
          : "Loading the market mode..."
    // The fee is put on what is shown, copied and sent; the saved quote stays at the plain prices.
    const cardFee = corrections[CARD_FEE_KEY] === "on"
    const withFee = (quote: NotebookQuote) => (cardFee ? feeQuote(quote) : quote)
    const quotes = state.saved?.quotes ?? []
    const latest = quotes[0]
    const current = latest && typeof carts !== "string" && quoteMatches(latest, carts, side, corrections) ? latest : undefined
    const metals = typeof carts === "string" ? [] : carts.map((c) => c.metalType)
    const customer = parsed.name ?? state.saved?.contact?.name ?? undefined
    const oldSpot = typeof carts !== "string" && liveSpotBehind(freshness.state, carts)
    // Re-pricing drops any typed spot, so only the feed matters there.
    const oldLiveSpot = freshness.state === "late" || freshness.state === "stale"

    const run = async (failure: string, work: () => Promise<string>) => {
        setBusy(true)
        setMessage("")
        try {
            setMessage(await work())
        } catch {
            setMessage(failure)
        } finally {
            setBusy(false)
        }
    }

    const importList = () =>
        run("Could not import from the Trade tool.", async () => {
            const reply = await requestTradeList()
            if (reply.status === "no-dashboard") return "Open the dashboard in this browser first."
            const list = reply.list
            if (!list) return "The Trade tool has no products for the metal on screen."
            const was = state.id === null && !state.draft.text ? null : parsed.type
            session.change((d) => appendTradeList(d, list, catalogueFrom(products), session.getState().writtenAt))
            return sideWarning(was, list.side) ?? "Added from the Trade tool."
        })

    const priceAndSave = () => {
        if (typeof carts === "string") return
        setAskOldSpot(null)
        void run("Could not price the quote. Check your connection and try again.", async () => {
            const noteId = await session.save()
            if (noteId === null) return "The note is not saved yet. Try again in a moment."
            session.quoteSaved(await api.createQuote(noteId, { side, carts }))
            session.change((d) => ({ corrections: { ...d.corrections, ...quotedSpots(carts) } }))
            return "Quote saved."
        })
    }

    /** From the note, not the old quote's lines, so untyped percentages follow today's market mode. */
    const reprice = (quote: NotebookQuote) =>
        run("Could not price the quote again.", async () => {
            if (typeof carts === "string") return carts
            const noteId = await session.save()
            if (noteId === null) return "The note is not saved yet. Try again in a moment."
            const live = carts.map(({ metalType, items }) => ({ metalType, items }))
            const next = await api.createQuote(noteId, { side, carts: live })
            session.quoteSaved(next)
            // The new version is at the live spot, so a typed one no longer applies.
            session.change((d) => ({
                corrections: {
                    ...d.corrections,
                    ...quotedSpots(live),
                    ...Object.fromEntries(live.map((c) => [spotKey(c.metalType), null])),
                },
            }))
            return `Quoted ${formatPrice(withFee(quote).total)} at ${when(quote.createdAt)}, now ${formatPrice(withFee(next).total)}.`
        })

    /** Writes first, while the click still allows it, then records that the price went out. */
    const copy = (element: Element, what: string, text: string, html?: string, sent?: NotebookQuote) =>
        run("Could not copy: the browser blocked the clipboard.", async () => {
            const clipboard = clipboardOf(element)
            const view = element.ownerDocument.defaultView ?? window
            if (html && "ClipboardItem" in view) {
                await clipboard.write([
                    new ClipboardItem({
                        "text/plain": new Blob([text], { type: "text/plain" }),
                        "text/html": new Blob([html], { type: "text/html" }),
                    }),
                ])
            } else {
                await clipboard.writeText(text)
            }
            if (!sent) return `${what} copied.`
            try {
                session.quoteSaved(await api.markSent(sent.id))
            } catch {
                return `${what} copied, but the quote could not be marked as sent.`
            }
            return `${what} copied.`
        })

    /** Holds rows and messages back until the person has seen that the spot is old. */
    const guarded = (element: Element, quote: NotebookQuote, copyNow: (element: Element) => void) => {
        const why = copyWarning(quote, freshness.state, corrections)
        if (why) setHeldCopy({ why, copy: copyNow })
        else copyNow(element)
    }

    const copyRows = (element: Element, quote: NotebookQuote, metal: MetalType) => {
        const cart = cartOf(withFee(quote), metal)
        const party = { customer, ...prefs.tradeSheet }
        const rows = quote.side === "buying" ? buildTradeSheetRows(cart, new Date(), party) : buildTradeSheetPurchaseRows(cart, party)
        void copy(element, `${METAL_NAMES[metal]} rows`, rows, undefined, quote)
    }

    const copyMessage = (element: Element, quote: NotebookQuote, metal: MetalType, channel: MessageChannel) => {
        const fill = (t: string | null | undefined) =>
            t
                ? renderQuoteText(t, { name: user?.firstName ?? "", spot_time: when(quote.createdAt) })
                : null
        const { text, html } = buildCustomerMessage({
            channel,
            transactionType: quote.side,
            inStock,
            cart: cartOf(withFee(quote), metal),
            customer,
            wording: features.redesign
                ? { opening: fill(template.data?.opening), closingNote: fill(template.data?.closingNote), signOff: prefs.quote.signOff }
                : undefined,
        })
        void copy(element, "Message", text, html, quote)
    }

    const openTrade = (quote: NotebookQuote, metal: MetalType) => {
        // With scrap, the note's own lines and today's spot go, not the saved quote's.
        if (scrapFor(metal).length) return openScrap(metal)
        return run("Could not open the Trade tool.", async () =>
            (await openInTradeTool({ ...tradeListOf(quote, metal), cardFee }))
                ? "Opened in the Trade tool."
                : "Open the dashboard in this browser first.",
        )
    }

    const details = contactDetails(parsed)
    const noteScrap = preview.v05 ? readNoteScrap(corrections) : []

    /** The note's scrap of one metal, for the Trade tool to price. */
    const scrapFor = (metal: MetalType) =>
        side === "selling" ? noteScrap.filter((line) => scrapMetal(line.category) === metal).map(({ category, weight }) => ({ category, weight })) : []

    /** A message or rows copied from here would leave the scrap out, so neither is offered. */
    const scrapHeld = side === "selling" && noteScrap.length > 0

    /**
     * One metal of the note as it reads now, its products and its scrap, at the note's typed spot or else the live one:
     * never a saved quote's, which may be old.
     */
    const openScrap = (metal: MetalType) =>
        run("Could not open the Trade tool.", async () => {
            // Products that cannot be priced yet would be missing from the list.
            if (parsed.products.length && typeof carts === "string") return carts
            const typed = typedSpot(corrections, metal)
            const spot = typed ?? spotPrices.find((s) => s.metalType === metal)?.priceEur
            if (!spot) return "There is no spot price for this yet. Type one above."
            const cart = typeof carts === "string" ? undefined : carts.find((c) => c.metalType === metal)
            const items = (cart?.items ?? []).map((item) => ({ ...item, productName: products.find((p) => p.id === item.productId)!.name }))
            const list = { metal, side, spot, items, scrap: scrapFor(metal), ...(typed ? {} : { liveSpot: true }) }
            return (await openInTradeTool(list)) ? "Opened in the Trade tool." : "Open the dashboard in this browser first."
        })

    return (
        <div className="flex flex-col gap-2 text-sm">
            <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="outline" disabled={busy} onClick={() => void importList()}>
                    Import from Trade tool
                </Button>
                {details && (
                    <Button size="sm" variant="outline" disabled={busy} onClick={(e) => void copy(e.currentTarget, "Details", details)}>
                        Copy details
                    </Button>
                )}
            </div>

            {metals.map((metal) => {
                const live = spotPrices.find((s) => s.metalType === metal)?.priceEur
                return (
                    <label key={metal} className="flex items-center gap-2">
                        <span className="text-muted-foreground w-24 text-xs font-medium">{METAL_NAMES[metal]} spot</span>
                        <input
                            type="number"
                            min={0}
                            step="any"
                            className={`${controlClass} w-32 tabular-nums`}
                            placeholder={live ? String(Math.round(live * 100) / 100) : "live"}
                            value={corrections[spotKey(metal)] ?? ""}
                            onChange={(e) => {
                                const spot = e.target.value || null
                                session.change((d) => ({ corrections: { ...d.corrections, [spotKey(metal)]: spot } }))
                            }}
                        />
                        <span className="text-muted-foreground text-xs">{typedSpot(corrections, metal) ? "your spot" : "live"}</span>
                    </label>
                )
            })}

            {parsed.products.length > 0 &&
                (typeof carts === "string" ? (
                    <p className="text-muted-foreground">{carts}</p>
                ) : askOldSpot === "price" ? (
                    <div role="alert" className="flex flex-wrap items-center gap-2">
                        <span>The live spot may be out of date{snapshotAt ? ` (from ${when(snapshotAt)})` : ""}. Type a spot above, or:</span>
                        <Button size="sm" variant="outline" disabled={busy} onClick={priceAndSave}>
                            Use the old price
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => setAskOldSpot(null)}>
                            Cancel
                        </Button>
                    </div>
                ) : (
                    !current && (
                        <Button size="sm" className="self-start" disabled={busy} onClick={() => (oldSpot ? setAskOldSpot("price") : priceAndSave())}>
                            {latest ? "Save new price" : "Price and save quote"}
                        </Button>
                    )
                ))}

            {noteScrap.length > 0 && (
                <section aria-label="Scrap" className="border-border flex flex-col gap-1.5 rounded-md border p-2">
                    <ul className="flex flex-col gap-1 text-xs">
                        {noteScrap.map((line) => (
                            <li key={line.key} className="flex items-center justify-between gap-2">
                                <span>{scrapName(line)}</span>
                                <Button
                                    size="sm"
                                    variant="ghost"
                                    className="max-[900px]:min-h-[44px]"
                                    aria-label={`Remove ${scrapName(line)}`}
                                    onClick={() => session.change((d) => ({ corrections: { ...d.corrections, [line.key]: null } }))}
                                >
                                    Remove
                                </Button>
                            </li>
                        ))}
                    </ul>
                    {side === "selling" ? (
                        <>
                            <p className="text-xs font-medium">
                                Scrap is not in this note's total. Messages and rows cannot be copied here: open it in the Trade tool to price and copy.
                            </p>
                            {[...new Set(noteScrap.map((line) => scrapMetal(line.category)))].map((metal) => (
                                <Button key={metal} size="sm" variant="outline" className="self-start max-[900px]:min-h-[44px]" disabled={busy} onClick={() => void openScrap(metal)}>
                                    Open {METAL_NAMES[metal].toLowerCase()} scrap in Trade tool
                                </Button>
                            ))}
                        </>
                    ) : (
                        <p className="text-muted-foreground text-xs">Scrap is not part of a Price quote.</p>
                    )}
                </section>
            )}

            {latest && (
                <section aria-label="Quote" className="border-border flex flex-col gap-2 rounded-md border p-2">
                    <p className="flex justify-between gap-2 font-medium">
                        <span>
                            <span className={latest.side === "buying" ? "text-[var(--price-text)]" : "text-[var(--buyback-text)]"}>
                                {latest.side === "buying" ? "Price" : "Buyback"}
                            </span>{" "}
                            at {when(latest.createdAt)}
                        </span>
                        <span className="tabular-nums">{formatPrice(withFee(latest).total)}</span>
                    </p>
                    <ul className="flex flex-col gap-0.5 text-xs">
                        {withFee(latest).lines.map((l, i) => (
                            <li key={i} className="flex justify-between gap-2">
                                <span>
                                    {l.quantity} x {l.product} ({l.percent}%)
                                </span>
                                <span className="tabular-nums">{formatPrice(l.lineTotal)}</span>
                            </li>
                        ))}
                    </ul>
                    <p className="text-muted-foreground text-xs">
                        Spot {quoteMetals(latest).map((m) => `${formatSpot(m, cartOf(latest, m).spot)}`).join(", ")}
                    </p>
                    {parsed.payment === "CASH" && isCashOverThreshold("cash", withFee(latest).total) && (
                        <p role="alert" className="text-destructive">
                            Cash of EUR 10,000 or more: do the extra checks.
                        </p>
                    )}
                    {latest.side === "buying" && (
                        <label className="flex items-center gap-2 text-xs">
                            <input
                                type="checkbox"
                                className="accent-primary size-4"
                                checked={cardFee}
                                onChange={(e) => {
                                    const value = e.target.checked ? "on" : null
                                    // A held copy still carries the old setting, so it has to be asked for again.
                                    setHeldCopy(null)
                                    session.change((d) => ({ corrections: { ...d.corrections, [CARD_FEE_KEY]: value } }))
                                }}
                            />
                            +{CARD_FEE_PERCENT}% card/cash fee
                        </label>
                    )}
                    {!current && typeof carts !== "string" && <p className="text-muted-foreground text-xs">The note has changed. Save the new price before copying.</p>}
                    {current && current.side === "buying" && (
                        <label className="flex items-center gap-2 text-xs">
                            <input type="checkbox" className="accent-primary size-4" checked={inStock} onChange={(e) => setInStock(e.target.checked)} />
                            In stock (for the message)
                        </label>
                    )}
                    {quoteMetals(latest).map((metal) => (
                        <div key={metal} className="flex flex-wrap items-center gap-1.5">
                            <span className="text-muted-foreground w-full text-xs font-medium">{METAL_NAMES[metal]}</span>
                            {current && (
                                <>
                                    <Button size="sm" variant="outline" disabled={busy || scrapHeld} onClick={(e) => guarded(e.currentTarget, current, (el) => copyRows(el, current, metal))}>
                                        Copy trade sheet rows
                                    </Button>
                                    <Button size="sm" variant="outline" disabled={busy || scrapHeld} onClick={(e) => guarded(e.currentTarget, current, (el) => copyMessage(el, current, metal, "whatsapp"))}>
                                        WhatsApp message
                                    </Button>
                                    <Button size="sm" variant="outline" disabled={busy || scrapHeld} onClick={(e) => guarded(e.currentTarget, current, (el) => copyMessage(el, current, metal, "email"))}>
                                        Email message
                                    </Button>
                                </>
                            )}
                            <Button size="sm" variant="ghost" disabled={busy} onClick={() => void openTrade(latest, metal)}>
                                Open in Trade tool
                            </Button>
                        </div>
                    ))}
                    <Button
                        size="sm"
                        variant="outline"
                        className="self-start"
                        disabled={busy || typeof carts === "string"}
                        onClick={() => (oldLiveSpot ? setAskOldSpot("reprice") : void reprice(latest))}
                    >
                        Re-price at live spot
                    </Button>
                    {askOldSpot === "reprice" && (
                        <div role="alert" className="flex flex-wrap items-center gap-2">
                            <span>The live spot may be out of date{snapshotAt ? ` (from ${when(snapshotAt)})` : ""}.</span>
                            <Button
                                size="sm"
                                variant="outline"
                                disabled={busy}
                                onClick={() => {
                                    setAskOldSpot(null)
                                    void reprice(latest)
                                }}
                            >
                                Use the old price
                            </Button>
                            <Button size="sm" variant="ghost" onClick={() => setAskOldSpot(null)}>
                                Cancel
                            </Button>
                        </div>
                    )}
                    {current && heldCopy && !scrapHeld && (
                        <div role="alert" className="flex flex-wrap items-center gap-2">
                            <span>{heldCopy.why} Re-price first, or:</span>
                            <Button
                                size="sm"
                                variant="outline"
                                disabled={busy}
                                onClick={(e) => {
                                    setHeldCopy(null)
                                    heldCopy.copy(e.currentTarget)
                                }}
                            >
                                Copy anyway
                            </Button>
                            <Button size="sm" variant="ghost" onClick={() => setHeldCopy(null)}>
                                Cancel
                            </Button>
                        </div>
                    )}
                    {quotes.length > 1 && (
                        <ul aria-label="Earlier versions" className="text-muted-foreground flex flex-col text-xs">
                            {quotes.slice(1).map((q) => (
                                <li key={q.id} className="flex justify-between gap-2">
                                    <span>
                                        Version {q.version}, {when(q.createdAt)}
                                        {q.sentAt ? ", sent" : ""}
                                    </span>
                                    <span className="tabular-nums">{formatPrice(withFee(q).total)}</span>
                                </li>
                            ))}
                        </ul>
                    )}
                </section>
            )}

            <p role="status" className="text-muted-foreground text-xs">
                {message}
            </p>
        </div>
    )
}
