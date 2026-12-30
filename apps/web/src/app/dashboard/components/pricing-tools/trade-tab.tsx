import { toast } from "sonner"
import { useMarketDataApi } from "@/api/market-data.api"
import { ArrowLeftRight, Flame, X, Plus, NotebookPen, PiggyBank } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { TRADE_FIRST_QTY_ID, usePricingTools } from "../../context/pricing-tools-context"
import { useSpotPrices } from "../../context/spot-prices-context"
import { MELT_CATEGORY_OPTIONS, useTradeTools } from "@/hooks/use-trade-tools.hook"
import { formatEuro, formatGrams, formatMetalName, formatPrice, formatSpot } from "../../utils/formatters"
import { describeApiError } from "../../utils/describe-error"
import { CustomerActions } from "./customer-actions"
import { ProductPicker } from "./product-picker"
import { copyRowsToClipboard } from "../table/copy-rows-button"
import { easyCopyRows, rowToUntick } from "../../utils/easy-copy-rows"
import { buildTradeSheetPurchaseRows, buildTradeSheetRows } from "../../utils/trade-sheet"
import { buildDisplayProducts } from "../table/product-grouping"
import { ToolSpotEditor } from "./tool-spot-editor"
import { useStaleSpotGuard } from "./stale-spot-guard"
import { QuoteAdjust } from "./quote-adjust"
import { listTotal, TRADE_METALS, withMetalName } from "@/lib/trade-list"
import { isWeighed, quoteTotal, scrapMetal, scrapName } from "@/lib/scrap"
import { features, preview } from "@/config/features"
import { useMyPermissions } from "@/api/permissions.api"
import { useMyPreferences } from "@/api/settings.api"
import { sendToNotebook } from "@/lib/notebook-channel"
import { tabThemeStyle } from "./tab-theme"
import { FieldLabel, SectionLabel, ErrorBanner, ResultHighlight } from "./tab-widgets"
import { cn } from "@/lib/utils"
import { CARD_FEE_PERCENT, GRAMS_PER_TROY_OUNCE } from "@goldilocks/shared-types"
import { feeProducts } from "@/lib/card-fee"
import { useUserPreference } from "@/hooks/use-user-preference.hook"
import { NumberInput } from "@/components/number-input"
import { isVariantProduct, variantChoices } from "../table/product-grouping"

export function TradeTab() {
    const { activeMetal, selectedProductIds, deselectProductId, pendingTradeProductId, clearPendingTradeProduct, setPlanOpen } = usePricingTools()
    const trade = useTradeTools(activeMetal, selectedProductIds, pendingTradeProductId, clearPendingTradeProduct)

    const showMeltButton = trade.transactionType === "selling"
    const showingMelt = trade.subTab === "melt" && showMeltButton
    // Re-themes by trade direction, using the same colours as the table's
    // columns: teal Price when the customer is buying from us, gold Buyback
    // when they're selling to us (the melt calculator stays inside whichever
    // direction's color is active; only its own toggle pill goes dark/active).
    const isPrice = trade.transactionType === "buying"
    const theme = isPrice ? "price" : "buyback"
    const loadError = trade.bootstrapError ? describeApiError(trade.bootstrapError, `load ${activeMetal.toLowerCase()} trade data`) : null

    return (
        <div className="flex flex-col gap-4 px-4 text-sm" style={tabThemeStyle(theme)}>
            {/* ── Mode row: single Price/Buyback toggle pill and the Melt switch ─── */}
            <div className="flex items-center gap-2">
                <Tooltip><TooltipTrigger asChild><button
                    type="button"
                    aria-pressed={!isPrice}
                    aria-label={isPrice ? "Quoting Price - switch to Buyback" : "Quoting Buyback - switch to Price"}
                    title={isPrice ? "Switch to Buyback" : "Switch to Price"}
                    onClick={() => trade.setTransactionType(isPrice ? "selling" : "buying")}
                    className="flex flex-1 cursor-pointer flex-col items-center justify-center rounded-full px-3.5 py-2.5 text-[var(--tab-accent-on)] transition-colors"
                    style={{ background: "var(--tab-accent)" }}
                >
                    <span className="text-base leading-tight font-extrabold">{isPrice ? "Price" : "Buyback"}</span>
                    <span className="mt-0.5 flex items-center gap-1 text-[11px] font-semibold opacity-85">
                        <ArrowLeftRight className="size-3" aria-hidden />
                        {isPrice ? "Buyback" : "Price"}
                    </span>
                </button></TooltipTrigger><TooltipContent side="bottom">Price = what the customer pays us. Buyback = what we pay the customer. Press P to flip.</TooltipContent></Tooltip>

                {showMeltButton && (
                    <button
                        type="button"
                        title="Melt / scrap calculator"
                        aria-label="Melt / scrap calculator"
                        aria-pressed={trade.subTab === "melt"}
                        onClick={() => trade.setSubTab(trade.subTab === "melt" ? "products" : "melt")}
                        className={cn(
                            "flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full border px-4 py-2.5 text-[13px] font-bold transition-colors",
                            preview.v10 && "max-[900px]:min-h-[44px]",
                            trade.subTab === "melt"
                                ? "border-foreground bg-foreground text-background"
                                : "border-border bg-card text-foreground",
                        )}
                    >
                        <Flame className="size-4" /> Melt
                    </button>
                )}

            </div>

            {showingMelt ? (
                <MeltPanel trade={trade} />
            ) : trade.bootstrapLoading ? (
                <div className="text-muted-foreground text-sm">Loading {activeMetal.toLowerCase()} trade data…</div>
            ) : trade.bootstrapError || !trade.bootstrap ? (
                <ErrorBanner
                    message={loadError?.message ?? `Unable to load trade data for ${activeMetal.toLowerCase()}.`}
                    next={loadError?.next ?? "Press refresh in the top bar, then try again."}
                />
            ) : (
                <TradePanel trade={trade} deselectProductId={deselectProductId} />
            )}

            {preview.v10 && (
                <Button type="button" variant="outline" className="cursor-pointer gap-1.5 max-[900px]:min-h-[44px]" onClick={() => setPlanOpen(true)}>
                    <PiggyBank className="size-4" aria-hidden /> Plan a budget
                </Button>
            )}
        </div>
    )
}

type TradeTools = ReturnType<typeof useTradeTools>

function TradePanel({ trade, deselectProductId }: { trade: TradeTools; deselectProductId: (id: number) => void }) {
    const { activeMetal, tableCopySource, cardFee } = usePricingTools()
    const { can } = useMyPermissions()
    // A person's own initials and branch from Settings; empty (or never loaded) keeps the sheet's defaults.
    const { prefs } = useMyPreferences()
    const { recalculate } = useMarketDataApi()
    const { displayPrices } = useSpotPrices()
    const percentLabel = trade.transactionType === "buying" ? "Premium %" : "Discount %"
    const mixed = trade.listMetals.length > 1
    // The product table keeps its short names; in the tool, where metals sit together, each name says its metal.
    const named = (productId: number, name: string) => {
        const metal = trade.products.find((p) => p.id === productId)?.metalType
        return metal ? withMetalName(name, metal) : name
    }
    // v05: the scrap lines of a Buyback quote. With none weighed, everything below is what it was.
    const scrapLines = preview.v05 && trade.transactionType === "selling" ? trade.scrapLines : []
    const scrap = scrapLines.some(isWeighed) ? trade.scrap : null
    const cart = scrap ? trade.quoteCart : trade.cartResult
    const pending = trade.cartPending || Boolean(scrap?.pending)
    const metals = scrap
        ? TRADE_METALS.filter((m) => trade.listMetals.includes(m) || scrap.filled.some((line) => scrapMetal(line.category) === m))
        : trade.listMetals
    const total = scrap ? quoteTotal(trade.items, trade.cartResult, scrap.filled, scrap.priced) : listTotal(trade.items, trade.cartResult)
    const empty = !trade.cartResult?.lines.length && !scrap
    const scrapError = scrap?.error ? describeApiError(scrap.error, "price the scrap line") : null
    const cartError = trade.cartError ? describeApiError(trade.cartError, "calculate this order") : null
    const totalLabel = trade.transactionType === "buying" ? `Total price to customer${cardFee ? `, incl. ${CARD_FEE_PERCENT}% fee` : ""}` : "Total buyback to customer"
    const staleSpot = useStaleSpotGuard(metals)
    // v10, the Quote panel: items, one total, one main button. The rest is under "Adjust".
    const quote = preview.v10

    const spotCard = (
        <div className="bg-card rounded-3xl border p-3.5">
            <ToolSpotEditor tool="trade" metal={activeMetal} id="trade-spot" />
        </div>
    )
    const percentField = (item: TradeTools["items"][number], className: string) => (
        <NumberInput
            step="0.01"
            value={item.percent}
            onValueChange={(n) => trade.updateItemPercent(item.id, n)}
            className={className}
            title={percentLabel}
            aria-label={`${percentLabel} for ${item.product?.name ?? "item"}`}
        />
    )
    const PERCENT_CLASS = "bg-background h-8 w-14 shrink-0 rounded-lg border-0 px-1 text-center text-xs shadow-none max-[900px]:h-[44px] max-[900px]:text-sm"
    // Grams of two metals added together mean nothing, so a mixed list shows them per metal.
    const weights = mixed ? (
        trade.listMetals.map((metal) => {
            const cart = trade.cartsByMetal[metal]
            return (
                <div key={metal} className="flex items-center justify-between gap-2 text-sm">
                    <span>{formatMetalName(metal)} at {formatSpot(metal, cart?.spot)}/oz</span>
                    <span className="font-medium tabular-nums">
                        {formatGrams(cart?.totalWeight)} · {formatEuro(cart?.averagePerGram)}/g
                    </span>
                </div>
            )
        })
    ) : (
        <>
            <div className="flex items-center justify-between text-sm">
                <span>Total weight</span>
                <span className="font-medium tabular-nums">{formatGrams(trade.cartResult?.totalWeight)}</span>
            </div>
            <div className="flex items-center justify-between text-sm">
                <span>Avg €/g</span>
                <span className="font-medium tabular-nums">{formatEuro(trade.cartResult?.averagePerGram)}</span>
            </div>
        </>
    )
    const ownSpots = trade.detachedSpots
        .filter((metal) => metal === activeMetal || metals.includes(metal))
        .flatMap((metal) => {
            const spot = trade.spots[metal]
            return spot ? [{ metal, spot }] : []
        })

    return (
        <div className="flex flex-col gap-4">
            {/* ── Spot price card ─────────────────────────────────────────── */}
            {!quote && spotCard}

            {/* ── Items — one card per line: product / qty / %. ──────────── */}
            <div className="flex flex-col gap-2">
                <FieldLabel>Items</FieldLabel>

                {trade.items.length > 0 && (
                    <div className="text-muted-foreground flex items-center gap-1.5 pr-1.5 pl-6 text-[11px] font-semibold">
                        <span className="flex-1">Product</span>
                        {trade.items.some((item) => item.product && variantChoices(item.product, trade.productsByMetal[item.metal]).length > 0) && (
                            <span className="w-[4.75rem] text-center">Variant</span>
                        )}
                        <span className="w-11 text-center">Qty</span>
                        {!quote && <span className="w-14 text-center">{trade.transactionType === "buying" ? "Prem %" : "Disc %"}</span>}
                        <span className="w-7" />
                    </div>
                )}

                {/* In the phone sheet (900px and under) the row's controls grow to 44px, a thumb-sized target. Pixels, not spacing steps: the theme's spacing unit is compact. The pickers need `!` to beat the Select's own data-[size] height. */}
                <div className="flex flex-col gap-1.5">
                    {trade.items.map((item, index) => {
                        // Products with variants (PAMP, CombiBar, US...) show the regular one in the product box and
                        // the variant in its own dropdown.
                        const metalProducts = trade.productsByMetal[item.metal]
                        const choices = item.product ? variantChoices(item.product, metalProducts) : []
                        const hasVariants = choices.length > 0
                        const productValue = hasVariants ? choices[0].product.id : item.productId
                        const options = metalProducts.filter((p) => !isVariantProduct(p) || (!hasVariants && p.id === item.productId))
                        const anyVariants = trade.items.some((i) => i.product && variantChoices(i.product, trade.productsByMetal[i.metal]).length > 0)
                        return (
                        <div key={item.id} className="bg-muted/40 flex items-center gap-1.5 rounded-2xl p-1.5 pl-2.5">
                            <span
                                className="w-5 shrink-0 text-center text-[10px] font-bold text-[var(--tab-accent-text)]"
                                title={formatMetalName(item.metal)}
                                aria-hidden
                            >
                                {METAL_SYMBOL[item.metal]}
                            </span>
                            <ProductPicker
                                products={options.map((p) => ({ ...p, name: withMetalName(p.name, item.metal) }))}
                                value={productValue}
                                onChange={(productId) => trade.updateItemProduct(item.id, productId)}
                                label={`${formatMetalName(item.metal)} product`}
                            />

                            {hasVariants ? (
                                <Select value={String(item.productId)} onValueChange={(value) => trade.updateItemProduct(item.id, Number(value))}>
                                    <SelectTrigger
                                        className="bg-background h-8 w-[4.75rem] shrink-0 cursor-pointer rounded-lg border-0 px-2 text-xs shadow-none max-[900px]:h-[44px]! max-[900px]:text-sm"
                                        aria-label={`Variant of ${item.product?.name ?? "item"}`}
                                    >
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {choices.map((choice) => (
                                            <SelectItem key={choice.product.id} value={String(choice.product.id)}>
                                                {choice.label}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            ) : (
                                anyVariants && <span className="w-[4.75rem] shrink-0" aria-hidden />
                            )}

                            <NumberInput
                                id={index === 0 ? TRADE_FIRST_QTY_ID : undefined}
                                min={1}
                                value={item.quantity}
                                onValueChange={(n) => trade.updateItemQuantity(item.id, n)}
                                className="bg-background h-8 w-11 shrink-0 rounded-lg border-0 px-1 text-center text-xs shadow-none max-[900px]:h-[44px] max-[900px]:text-sm"
                                title="Quantity"
                                aria-label={`Quantity of ${item.product?.name ?? "item"}`}
                            />
                            {!quote && percentField(item, PERCENT_CLASS)}
                            <button
                                type="button"
                                aria-label="Remove item"
                                onClick={() => {
                                    const row = rowToUntick(trade.items, item.id)
                                    const undo = trade.removeItem(item.id)
                                    if (preview.v09 && item.product) {
                                        // As the message after adding: at the top on a phone, with a thumb-sized Undo.
                                        const phone = features.redesign && window.matchMedia("(max-width: 900px)").matches
                                        toast(`Removed ${named(item.product.id, item.product.name)}`, {
                                            ...(phone && { position: "top-center" as const, actionButtonStyle: { minHeight: 44, minWidth: 44 } }),
                                            action: { label: "Undo", onClick: undo },
                                        })
                                    }
                                    // Keep the product table's checkbox in sync — otherwise
                                    // re-checking/unchecking that row would be the only way
                                    // to bring the item back, which is backwards from here.
                                    // v09: the list and the ticks are apart, so a removed line leaves them alone.
                                    if (row !== null && !preview.v09) deselectProductId(row)
                                }}
                                className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors max-[900px]:size-[44px]"
                            >
                                <X className="size-3.5" />
                            </button>
                        </div>
                        )
                    })}
                </div>

                <button
                    type="button"
                    onClick={trade.addItem}
                    className={cn(
                        "flex cursor-pointer items-center justify-center gap-1.5 rounded-2xl border-[1.5px] border-dashed py-2.5 text-sm font-bold text-[var(--tab-accent-text)]",
                        quote && "max-[900px]:min-h-[44px]",
                    )}
                    style={{ borderColor: "var(--tab-accent)" }}
                >
                    <Plus className="size-4" /> Add item
                </button>

                {preview.v05 && trade.transactionType === "selling" && <ScrapRows trade={trade} />}
                {preview.v05 && trade.heldScrap > 0 && (
                    <p className="text-muted-foreground text-xs">Scrap lines are not part of a Price quote. Switch to Buyback to see them.</p>
                )}
            </div>

            {cartError && <ErrorBanner message={cartError.message} next={cartError.next} />}
            {scrapError && <ErrorBanner message={scrapError.message} next={scrapError.next} />}

            {/* ── Results ─────────────────────────────────────────────────── */}
            <div className="flex flex-col gap-2" data-tour="total">
                {!quote && <SectionLabel>RESULTS</SectionLabel>}

                {trade.cartResult?.lines.map((line, index) => (
                    <div key={`${line.productId}-${index}`} className="flex items-center justify-between">
                        <div>
                            <div className="font-medium">{line.quantity} × {named(line.productId, line.product)}</div>
                            {!quote && (
                                <div className="text-muted-foreground text-xs tabular-nums">
                                    {formatGrams(line.weight)} · {line.percent.toFixed(2)}%
                                </div>
                            )}
                        </div>
                        <div className="font-semibold tabular-nums">{formatPrice(line.lineTotal)}</div>
                    </div>
                ))}

                {scrapLines.filter(isWeighed).map((line) => {
                    const priced = scrap?.priced.find((p) => p.id === line.id)
                    return (
                        <div key={line.id} className="flex items-center justify-between gap-2">
                            <div className="font-medium">{scrapName(line)}</div>
                            <div className="font-semibold tabular-nums">
                                {priced ? formatPrice(priced.value) : scrap?.error ? "Not priced" : "Pricing..."}
                            </div>
                        </div>
                    )
                })}

                {!quote && weights}

                <ResultHighlight label={totalLabel} value={formatPrice(total)} large={quote} />

                <CustomerActions
                    cart={cart}
                    transactionType={trade.transactionType}
                    fetchOtherSide={trade.quoteOppositeSide}
                    pending={pending}
                    beforeOpen={staleSpot.guard}
                    disabled={empty || Boolean(scrap?.error)}
                    tradeSheetTarget={trade.transactionType === "buying" ? "sales" : "purchases"}
                    tradeSheetMetals={metals}
                    onCopyTradeSheet={(metal) => {
                        const melted = scrap?.priced.filter((line) => line.metal === metal) ?? []
                        const products = trade.cartsByMetal[metal]
                        const spot = products?.spot ?? melted[0]?.spot
                        // Each scrap line is one row: quantity 1, at the whole line's value.
                        const lines = [
                            ...(products?.lines ?? []),
                            ...melted.map((line) => ({ productId: 0, sku: "", product: scrapName(line), weight: line.weight, quantity: 1, percent: 0, unitPrice: line.value, lineTotal: line.value })),
                        ]
                        const unpriced = scrap && (scrap.priced.length !== scrap.filled.length || (trade.listMetals.includes(metal) && !products))
                        if (pending || unpriced || spot === undefined || !lines.length) {
                            toast.info("Still repricing - try again in a moment.")
                            return
                        }
                        const cart = { metalType: metal, spot, lines }
                        navigator.clipboard
                            .writeText(
                                trade.transactionType === "buying"
                                    ? buildTradeSheetRows(cart, new Date(), prefs.tradeSheet)
                                    : buildTradeSheetPurchaseRows(cart, prefs.tradeSheet),
                            )
                            .then(() => toast.success(`Copied ${cart.lines.length} ${formatMetalName(metal).toLowerCase()} trade sheet row${cart.lines.length === 1 ? "" : "s"}: paste in column A`))
                            .catch(() => toast.error("Couldn't copy to clipboard"))
                    }}
                    onCopy={(scope) => {
                        const source = tableCopySource.current
                        if (!source) return
                        if (scrap) {
                            // The table has no rows for scrap: say so rather than leave it out unnoticed.
                            if (!trade.listMetals.length) return void toast.info("Scrap lines are not in a table copy. Use the message or the trade sheet.")
                            toast.warning("The table copy leaves out the scrap lines.")
                        }
                        // Each line is copied at its own premium or discount, from its metal's Trade tool spot.
                        const quote = { side: trade.transactionType, spots: trade.spots, products: trade.products, cardFee }
                        // While those spots follow the cards, the table's own prices are already right.
                        if (!trade.detachedSpots.length) {
                            void copyRowsToClipboard(easyCopyRows(trade.items, source.products, quote), source.visibleColumnIds, scope, source.simple)
                            return
                        }
                        const overrides = { ...displayPrices }
                        for (const metal of trade.detachedSpots) overrides[metal] = trade.spots[metal] ?? overrides[metal]
                        void recalculate(overrides)
                            .then((priced) => {
                                const shown = buildDisplayProducts(cardFee ? feeProducts(priced) : priced)
                                return copyRowsToClipboard(easyCopyRows(trade.items, shown, quote), source.visibleColumnIds, scope, source.simple)
                            })
                            .catch(() => toast.error("Couldn't price the copy at your spot"))
                    }}
                />
                {can("page.notebook") && (
                    <Button
                        type="button"
                        variant="outline"
                        className={cn("cursor-pointer", quote && "max-[900px]:min-h-[44px]")}
                        disabled={!trade.tradeLists.length}
                        onClick={() => {
                            // One message per metal: the note collects them.
                            void (async () => {
                                for (const list of trade.tradeLists) {
                                    if (!(await sendToNotebook(list))) return toast.error("Open the notebook first")
                                }
                                toast.success("Sent to the notebook")
                            })()
                        }}
                    >
                        <NotebookPen className="size-4" /> Send to notebook
                    </Button>
                )}
                {quote && (
                    <QuoteAdjust ownSpots={ownSpots}>
                        {spotCard}
                        {trade.items.some((item) => item.product) && (
                            <div className="flex flex-col gap-1.5">
                                <FieldLabel>{percentLabel}</FieldLabel>
                                {trade.items.map(
                                    (item) =>
                                        item.product && (
                                            <div key={item.id} className="bg-muted/40 flex items-center justify-between gap-2 rounded-2xl p-1.5 pl-3">
                                                <span className="min-w-0 text-xs font-medium">{named(item.product.id, item.product.name)}</span>
                                                {percentField(item, PERCENT_CLASS)}
                                            </div>
                                        ),
                                )}
                            </div>
                        )}
                        <div className="flex flex-col gap-1.5">
                            <FieldLabel>Weights</FieldLabel>
                            {trade.cartResult?.lines.map((line, index) => (
                                <div key={`${line.productId}-${index}`} className="flex items-center justify-between gap-2 text-sm">
                                    <span>{line.quantity} × {named(line.productId, line.product)}</span>
                                    <span className="font-medium tabular-nums">{formatGrams(line.weight)}</span>
                                </div>
                            ))}
                            {weights}
                        </div>
                    </QuoteAdjust>
                )}
                {staleSpot.dialog}
            </div>
        </div>
    )
}

type WeightUnit = "g" | "oz"

const METAL_SYMBOL = { GOLD: "Au", SILVER: "Ag", PLATINUM: "Pt", PALLADIUM: "Pd" } as const

function ScrapRows({ trade }: { trade: TradeTools }) {
    return (
        <>
            {trade.scrapLines.map((line, index) => {
                const name = `scrap line ${index + 1}`
                return (
                    <div key={line.id} role="group" aria-label={name} className="bg-muted/40 flex items-center gap-1.5 rounded-2xl p-1.5 pl-2.5">
                        <span className="w-5 shrink-0 text-center text-[10px] font-bold text-[var(--tab-accent-text)]" aria-hidden>
                            {METAL_SYMBOL[scrapMetal(line.category)]}
                        </span>
                        <span className="min-w-0 flex-1 text-xs font-semibold">Scrap</span>
                        <NumberInput
                            step="0.1"
                            min={0}
                            value={line.weight || null}
                            onValueChange={(weight) => trade.updateScrap(line.id, { weight: Math.max(0, weight) })}
                            className="bg-background h-8 w-20 shrink-0 rounded-lg border-0 px-1 text-center text-xs shadow-none max-[900px]:h-[44px] max-[900px]:text-sm"
                            placeholder="Weight"
                            aria-label={`Weight in grams of ${name}`}
                        />
                        <span className="text-muted-foreground text-xs">g</span>
                        <Select value={line.category} onValueChange={(v) => trade.updateScrap(line.id, { category: v as typeof line.category })}>
                            <SelectTrigger
                                className="bg-background h-8 w-[4.75rem] shrink-0 cursor-pointer rounded-lg border-0 px-2 text-xs shadow-none max-[900px]:h-[44px]! max-[900px]:text-sm"
                                aria-label={`Category of ${name}`}
                            >
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                {MELT_CATEGORY_OPTIONS.map((category) => (
                                    <SelectItem key={category} value={category}>
                                        {category}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                        <button
                            type="button"
                            aria-label={`Remove ${name}`}
                            onClick={() => trade.removeScrap(line.id)}
                            className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors max-[900px]:size-[44px]"
                        >
                            <X className="size-3.5" />
                        </button>
                    </div>
                )
            })}
            <button
                type="button"
                onClick={trade.addScrap}
                className="flex cursor-pointer items-center justify-center gap-1.5 rounded-2xl border-[1.5px] border-dashed py-2.5 text-sm font-bold text-[var(--tab-accent-text)] max-[900px]:min-h-[44px]"
                style={{ borderColor: "var(--tab-accent)" }}
            >
                <Flame className="size-4" aria-hidden /> Add scrap or melt
            </button>
        </>
    )
}

function MeltPanel({ trade }: { trade: TradeTools }) {
    const meltMetal = trade.meltMetal
    // Grams stay the source of truth (the API takes grams); the unit only changes how the field reads and parses.
    const [unit, setUnit] = useUserPreference<WeightUnit>("melt-weight-unit", "g")
    const inOunces = unit === "oz"
    const grams = trade.meltWeight
    const otherHint = Number.isFinite(grams) ? (inOunces ? `= ${grams.toFixed(2)} g` : `= ${(grams / GRAMS_PER_TROY_OUNCE).toFixed(4)} oz t`) : ""
    const meltError = trade.meltError ? describeApiError(trade.meltError, "calculate the melt value") : null

    return (
        <div className="flex flex-col gap-4">
            <div className="bg-card flex flex-col gap-2.5 rounded-3xl border p-3.5">
                <div className="flex items-center justify-between gap-2">
                    <FieldLabel>{inOunces ? "Weight (oz t)" : "Weight (g)"}</FieldLabel>
                    <div className="bg-muted flex items-center gap-1 rounded-full p-1" role="group" aria-label="Weight unit">
                        {(["g", "oz"] as const).map((option) => {
                            const active = option === unit
                            return (
                                <button
                                    key={option}
                                    type="button"
                                    onClick={() => setUnit(option)}
                                    aria-pressed={active}
                                    aria-label={option === "g" ? "Grams" : "Troy ounces"}
                                    className={cn(
                                        "h-[36px] min-w-[44px] cursor-pointer rounded-full px-3 text-xs font-bold transition-colors",
                                        active ? "text-[var(--tab-accent-on)]" : "text-muted-foreground hover:text-foreground",
                                    )}
                                    style={active ? { background: "var(--tab-accent)" } : undefined}
                                >
                                    {option}
                                </button>
                            )
                        })}
                    </div>
                </div>
                <NumberInput
                    id="melt-weight"
                    step={inOunces ? "0.01" : "0.1"}
                    value={trade.meltWeight}
                    onValueChange={trade.setMeltWeight}
                    scale={inOunces ? 1 / GRAMS_PER_TROY_OUNCE : 1}
                    decimals={inOunces ? 4 : 2}
                    className="h-10 rounded-xl"
                />
                {otherHint && <div className="text-muted-foreground -mt-1 text-xs tabular-nums">{otherHint}</div>}

                <FieldLabel>Category</FieldLabel>
                <Select value={trade.meltCategory} onValueChange={(v) => trade.setMeltCategory(v as typeof trade.meltCategory)}>
                    <SelectTrigger id="melt-category" className="h-10 w-full cursor-pointer rounded-xl">
                        <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                        {MELT_CATEGORY_OPTIONS.map((category) => (
                            <SelectItem key={category} value={category}>
                                {category}
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>
            </div>

            <div className="bg-card rounded-3xl border p-3.5">
                <ToolSpotEditor tool="melt" metal={meltMetal} id="melt-spot" label={`${formatMetalName(meltMetal)} spot price`} />
            </div>

            {meltError && <ErrorBanner message={meltError.message} next={meltError.next} />}

            <div className="flex flex-col gap-2">
                <SectionLabel>RESULTS</SectionLabel>
                <div className="flex items-center justify-between text-sm">
                    <span>Spot per gram</span>
                    <span className="font-medium tabular-nums">{formatEuro(trade.meltResult?.spotPerGram)}</span>
                </div>
                <div className="flex items-center justify-between text-sm">
                    <span>Market value</span>
                    <span className="font-medium tabular-nums">{formatEuro(trade.meltResult && trade.meltResult.spotPerGram * trade.meltResult.weight)}</span>
                </div>

                <ResultHighlight label="Estimated payout" value={formatPrice(trade.meltResult?.meltValue)} />
            </div>
        </div>
    )
}
