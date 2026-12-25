import { TriangleAlert } from "lucide-react"
import type { MetalType } from "@goldilocks/shared-types"
import { Skeleton } from "@/components/ui/skeleton"
import { useMarketData } from "@/hooks/use-market-data.hook"
import { useUserPreference } from "@/hooks/use-user-preference.hook"
import { formatGrams, formatMetalName, formatPrice, formatSnapshotTime } from "../../dashboard/utils/formatters"
import type { DisplayProduct } from "../../dashboard/components/table/product-grouping"
import { BOARD_METALS, autoMetal, boardLists, type BoardView } from "../board-model"
import { FullscreenButton, SegButton, useNow, useWakeLock } from "../board-parts"
import { priceNotice } from "./price-notice"

/**
 * The customer screen: the price board's selling prices and nothing else. No buyback, spot, premium, stock or links to
 * other pages, and no pop-ups: what a customer needs to know about old prices is written on the page.
 */
export default function CustomerScreenPage() {
    const { products, spotPrices, freshness, feedStatus, degradedMetals, snapshotAt, loading, error } = useMarketData({ customerFacing: true })
    const [stored, setView] = useUserPreference<string>("customer-screen-view", "GOLD")
    const now = useNow(1000)
    useWakeLock()

    const view: BoardView = stored === "auto" || (BOARD_METALS as string[]).includes(stored) ? (stored as BoardView) : "GOLD"
    const metal: MetalType = view === "auto" ? autoMetal(products, now) : view
    const lists = boardLists(products, metal, [])
    const empty = products.length === 0
    const unavailable = empty && !loading && (error != null || feedStatus === "offline")
    const notice = empty
        ? null
        : priceNotice({
              freshness: freshness.state,
              feedStatus,
              failed: error != null,
              metalDoubtful: degradedMetals.includes(metal) || spotPrices.some((s) => s.metalType === metal && s.isFallback),
          })

    return (
        <div className="bg-background text-foreground flex min-h-svh flex-col gap-4 p-4 tabular-nums lg:p-6">
            <header className="flex flex-wrap items-center gap-3">
                <div className="min-w-[200px] flex-1">
                    <h1 className="text-2xl font-bold lg:text-3xl">Today's prices</h1>
                    {snapshotAt && <p className="text-muted-foreground text-sm">Prices from {formatSnapshotTime(snapshotAt)}</p>}
                </div>
                <time className="text-2xl font-bold lg:text-3xl" dateTime={new Date(now).toISOString()}>
                    {new Date(now).toLocaleTimeString("en-IE", { hour: "2-digit", minute: "2-digit" })}
                </time>
                <FullscreenButton />
            </header>

            {notice && (
                <p role="status" className="bg-card flex items-center gap-3 rounded-xl border p-3 text-base font-semibold lg:text-lg">
                    <TriangleAlert aria-hidden className="text-status-warn size-5 shrink-0" />
                    {notice}
                </p>
            )}

            <div role="group" aria-label="Metal" className="bg-muted flex w-fit max-w-full gap-1 overflow-x-auto rounded-xl p-1">
                {BOARD_METALS.map((m) => (
                    <SegButton key={m} active={view === m} onClick={() => setView(m)}>
                        {formatMetalName(m)}
                    </SegButton>
                ))}
                <SegButton active={view === "auto"} onClick={() => setView("auto")} title="Shows each metal in turn, every 20 seconds">
                    Rotate
                </SegButton>
            </div>

            <main className="grid flex-1 grid-cols-1 content-start items-start gap-4 lg:grid-cols-2">
                {unavailable ? (
                    <p className="text-muted-foreground py-16 text-center text-lg lg:col-span-2">
                        Prices are not available right now. Please ask a member of staff.
                    </p>
                ) : empty && loading ? (
                    <>
                        <Skeleton className="h-96 rounded-xl" />
                        <Skeleton className="h-96 rounded-xl" />
                    </>
                ) : (
                    <>
                        <PriceList title={`${formatMetalName(metal)} bars`} rows={lists.bars} />
                        <PriceList title={`${formatMetalName(metal)} coins`} rows={lists.coins} />
                    </>
                )}
            </main>

            <footer className="text-muted-foreground text-xs">
                Price includes VAT where it applies. Prices move with the market; a member of staff confirms the price when you buy.
            </footer>
        </div>
    )
}

function PriceList({ title, rows }: { title: string; rows: DisplayProduct[] }) {
    const grid = "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-3 sm:px-4"
    return (
        <section aria-label={title} className="bg-card min-w-0 overflow-hidden rounded-xl border">
            <div className={`${grid} bg-muted text-muted-foreground min-h-11 border-b`}>
                <h2 className="text-foreground text-base font-semibold">{title}</h2>
                <span className="text-price-text text-right text-xs font-semibold tracking-wide uppercase">Price</span>
            </div>
            {rows.length === 0 ? (
                <p className="text-muted-foreground px-4 py-6 text-sm">No products here.</p>
            ) : (
                <ul>
                    {rows.map((p) => (
                        <li key={p.id} className={`${grid} min-h-12 border-b py-1 last:border-b-0`}>
                            <span className="min-w-0 text-base font-semibold lg:text-lg">
                                {p.name} <span className="text-muted-foreground text-xs font-medium whitespace-nowrap">{formatGrams(p.weight)}</span>
                            </span>
                            {/* A zero is a price that could not be worked out, never something to offer a customer. */}
                            <span className="text-price-text text-right text-lg font-extrabold lg:text-2xl">
                                {p.priceSell > 0 ? formatPrice(p.priceSell) : "Ask us"}
                            </span>
                        </li>
                    ))}
                </ul>
            )}
        </section>
    )
}
