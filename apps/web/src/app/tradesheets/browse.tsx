import { useEffect, useState, type ReactNode } from "react"
import { useQuery } from "@tanstack/react-query"
import { canFindPLine, type TradesheetLot, type TradesheetLotView, type TradesheetPLine, type TradesheetSale } from "@goldilocks/shared-types"
import { toast } from "sonner"
import { Copy } from "lucide-react"
import { useTradesheetImportApi } from "@/api/tradesheet-import.api"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { queryKeys } from "@/lib/query-keys"
import { cn } from "@/lib/utils"

const PAGE = 50
const METAL = { GOLD: "Gold", SILVER: "Silver", PGM: "PGM" } as const
const STATE: Record<TradesheetSale["state"], string> = {
    QUOTE: "Quote",
    AWAITING_HEDGE: "Awaiting hedge",
    HEDGED: "Hedged",
    INVOICED: "Invoiced",
    DEFERRED: "Deferred",
    UNKNOWN: "Unknown",
}
const WARN = "border-amber-500/50 bg-amber-500/10 text-amber-900 dark:text-amber-200"

type OpenLot = (id: number) => void

/** Search box, metal filter and paging shared by the sales and lot lists. */
function useListFilters() {
    const [text, setText] = useState("")
    const [q, setQ] = useState("")
    const [metal, setMetal] = useState<"" | keyof typeof METAL>("")
    const [offset, setOffset] = useState(0)

    useEffect(() => {
        const t = setTimeout(() => setQ(text.trim()), 300)
        return () => clearTimeout(t)
    }, [text])

    const bar = (extra?: ReactNode) => (
        <div className="flex flex-wrap gap-3">
            <Input
                type="search"
                aria-label="Search reference, client or product"
                placeholder="Search reference, client, product"
                className="max-w-sm"
                value={text}
                onChange={(e) => {
                    setText(e.target.value)
                    setOffset(0)
                }}
            />
            <select
                aria-label="Metal"
                className="border-input bg-background h-9 rounded-md border px-2 text-sm"
                value={metal}
                onChange={(e) => {
                    setMetal(e.target.value as typeof metal)
                    setOffset(0)
                }}
            >
                <option value="">All metals</option>
                <option value="GOLD">Gold</option>
                <option value="SILVER">Silver</option>
                <option value="PGM">PGM</option>
            </select>
            {extra}
        </div>
    )
    return { q, metal, offset, setOffset, bar }
}

function Pager({ total, offset, onOffset }: { total: number; offset: number; onOffset: (n: number) => void }) {
    if (total <= PAGE) return null
    return (
        <div className="flex items-center justify-between gap-2 pt-3 text-sm">
            <span className="text-muted-foreground tabular-nums">
                {offset + 1} to {Math.min(offset + PAGE, total)} of {total}
            </span>
            <span className="flex gap-2">
                <Button variant="outline" size="sm" disabled={offset === 0} onClick={() => onOffset(Math.max(0, offset - PAGE))}>
                    Previous
                </Button>
                <Button variant="outline" size="sm" disabled={offset + PAGE >= total} onClick={() => onOffset(offset + PAGE)}>
                    Next
                </Button>
            </span>
        </div>
    )
}

function Empty({ loading, failed, children }: { loading: boolean; failed: boolean; children: ReactNode }) {
    return (
        <p className="text-muted-foreground py-6 text-center text-sm">
            {failed ? "Could not load this list." : loading ? "Loading..." : children}
        </p>
    )
}

const meta = (...parts: Array<string | null>) => parts.filter(Boolean).join(" · ")

/** One sale. Wraps on a phone; the lot button drills to what it was taken from. */
function SaleLine({ sale, onOpenLot, onFindPLine }: { sale: TradesheetSale; onOpenLot?: OpenLot; onFindPLine?: (id: number) => void }) {
    const { lot } = sale
    return (
        <li className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 py-3">
            <div className="min-w-0 space-y-0.5">
                <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs">{sale.reference}</span>
                    <Badge variant="secondary">{STATE[sale.state]}</Badge>
                    {sale.missingFromImport && <Badge variant="outline" className={WARN}>Not in the latest file</Badge>}
                </div>
                <div className="text-sm font-medium break-words">{sale.client}</div>
                <div className="text-muted-foreground text-sm break-words">
                    {meta(`${sale.qty ?? "?"} x ${sale.product}`, METAL[sale.metal], sale.date, sale.branchCode)}
                </div>
            </div>
            {onOpenLot &&
                (lot ? (
                    <Button variant="outline" size="sm" className="h-auto flex-col items-start py-1.5" onClick={() => onOpenLot(lot.id)}>
                        <span className="font-mono text-xs">{lot.reference}</span>
                        <span className="text-muted-foreground text-xs tabular-nums">
                            {lot.left === null ? "quantity unknown" : `${lot.left} of ${lot.qty} left`}
                        </span>
                    </Button>
                ) : (
                    <div className="flex flex-col items-start gap-1.5">
                        <span className="text-muted-foreground max-w-56 text-sm break-words">
                            {sale.lotKey ? `${sale.cpty}: lot not imported` : (sale.cpty ?? "No lot named")}
                        </span>
                        {onFindPLine && canFindPLine(sale) && (
                            <Button variant="outline" size="sm" onClick={() => onFindPLine(sale.id)}>
                                Find P-line
                            </Button>
                        )}
                    </div>
                ))}
        </li>
    )
}

export function SalesView({ onOpenLot }: { onOpenLot: OpenLot }) {
    const api = useTradesheetImportApi()
    const { q, metal, offset, setOffset, bar } = useListFilters()
    const [finding, setFinding] = useState<number | null>(null)
    const list = useQuery({
        queryKey: queryKeys.tradesheets.sales(q, metal, offset),
        queryFn: () => api.sales({ q: q || undefined, metal: metal || undefined, limit: PAGE, offset }),
        placeholderData: (prev) => prev,
    })
    return (
        <div className="space-y-4">
            {bar()}
            <Card>
                <CardContent className="pt-2">
                    {!list.data?.rows.length ? (
                        <Empty loading={list.isLoading} failed={list.isError}>
                            {q || metal ? "No sale matches." : "No sales imported yet."}
                        </Empty>
                    ) : (
                        <ul className="divide-y">
                            {list.data.rows.map((s) => (
                                <SaleLine key={s.id} sale={s} onOpenLot={onOpenLot} onFindPLine={setFinding} />
                            ))}
                        </ul>
                    )}
                    <Pager total={list.data?.total ?? 0} offset={offset} onOffset={setOffset} />
                </CardContent>
            </Card>
            <PLinePanel saleId={finding} onClose={() => setFinding(null)} />
        </div>
    )
}

async function copy(value: string) {
    try {
        await navigator.clipboard.writeText(value)
        toast.success(`Copied ${value}`)
    } catch {
        toast.error("Could not copy. Select the text and copy it.")
    }
}

function CopyValue({ label, value }: { label: string; value: string }) {
    return (
        <Button variant="outline" size="sm" className="h-auto min-w-0 py-1.5 whitespace-normal" onClick={() => void copy(value)}>
            <Copy className="size-3.5 shrink-0" aria-hidden />
            <span className="text-muted-foreground">{label}</span>
            <span className="font-mono text-xs break-all">{value}</span>
        </Button>
    )
}

function PLine({ suggestion: p, saleQty }: { suggestion: TradesheetPLine; saleQty: number | null }) {
    const notes = [
        p.checkComment && "Read the comment before using this lot",
        p.covers === false && `Only ${p.lot.left} left, the sale is for ${saleQty}`,
        p.receivedAfterSale && "Received after the sale",
        !p.sameName && "Same product, worded differently",
        !p.sameBranch && "Another branch",
    ].filter((n): n is string => Boolean(n))
    return (
        <li className="space-y-2 py-3">
            <div className="flex items-start justify-between gap-4">
                <LotSummary lot={p.lot} />
                <Left lot={p.lot} />
            </div>
            {notes.length > 0 && (
                <div className="flex flex-wrap gap-2">
                    {notes.map((n) => (
                        <Badge key={n} variant="outline" className={cn(WARN, "whitespace-normal")}>
                            {n}
                        </Badge>
                    ))}
                </div>
            )}
            <div className="flex flex-wrap gap-2">
                <CopyValue label="For CPTY" value={p.lot.reference} />
                {p.soldComment && <CopyValue label="For Comments" value={p.soldComment} />}
            </div>
        </li>
    )
}

/** The lots a sale with no lot could come from. Nothing is saved: staff pick one and write it in the sheet. */
function PLinePanel({ saleId, onClose }: { saleId: number | null; onClose: () => void }) {
    const api = useTradesheetImportApi()
    // The last sale asked about stays on screen while the panel slides shut.
    const [shown, setShown] = useState(saleId)
    if (saleId !== null && saleId !== shown) setShown(saleId)
    const found = useQuery({
        queryKey: queryKeys.tradesheets.plines(shown ?? 0),
        queryFn: () => api.plines(shown!),
        enabled: shown !== null,
    })
    const data = found.data
    return (
        <Sheet open={saleId !== null} onOpenChange={(open) => !open && onClose()}>
            <SheetContent className="w-full gap-0 overflow-y-auto sm:max-w-xl">
                <SheetHeader>
                    <SheetTitle>Find P-line</SheetTitle>
                    <SheetDescription>
                        Suggestions from the imported purchase lots. Check one, copy it into the sheet, then import the month again.
                    </SheetDescription>
                </SheetHeader>
                <div className="space-y-4 px-4 pb-6">
                    {!data ? (
                        <Empty loading={found.isLoading} failed={found.isError}>
                            Sale not found.
                        </Empty>
                    ) : (
                        <>
                            <ul>
                                <SaleLine sale={data.sale} />
                            </ul>
                            {data.rows.length === 0 ? (
                                <p className="text-muted-foreground py-3 text-sm">
                                    {data.sale.lot
                                        ? "This sale now has a lot."
                                        : data.productKnown
                                          ? "No imported lot of this product has items left."
                                          : "The sheet gives no product for this sale, so no lot can be matched."}
                                </p>
                            ) : (
                                <div>
                                    <h3 className="text-sm font-medium">
                                        {data.total > data.rows.length ? `Best ${data.rows.length} of ${data.total} lots` : `Lots that could fit (${data.total})`}
                                    </h3>
                                    <ul className="divide-y">
                                        {data.rows.map((p) => (
                                            <PLine key={p.lot.id} suggestion={p} saleQty={data.sale.qty} />
                                        ))}
                                    </ul>
                                </div>
                            )}
                        </>
                    )}
                </div>
            </SheetContent>
        </Sheet>
    )
}

/** Why a lot is on the review list, in words. */
function disagreement(l: TradesheetLot) {
    return l.commentSold === null
        ? `No "N sold" comment, but the sales took ${l.sold}.`
        : `Comment says ${l.commentSold} sold, the sales add up to ${l.sold}.`
}

function LotSummary({ lot }: { lot: TradesheetLot }) {
    return (
        <div className="min-w-0 space-y-0.5 text-left">
            <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-xs">{lot.reference}</span>
                {lot.overBy > 0 && <Badge variant="outline" className={WARN}>{lot.overBy} more sold than bought</Badge>}
                {lot.repeat && <Badge variant="outline" className={WARN}>Repeated reference: sales count on the first row</Badge>}
                {lot.missingFromImport && <Badge variant="outline" className={WARN}>Not in the latest file</Badge>}
            </div>
            <div className="text-sm font-medium break-words">{lot.client}</div>
            <div className="text-muted-foreground text-sm break-words">
                {meta(`${lot.qty ?? "?"} x ${lot.product}`, METAL[lot.metal], lot.received, lot.branchCode)}
            </div>
            {lot.comment && <div className="text-muted-foreground text-sm break-words">Comment: {lot.comment}</div>}
            {lot.disagrees && <div className="text-sm break-words text-amber-700 dark:text-amber-300">{disagreement(lot)}</div>}
        </div>
    )
}

const Left = ({ lot }: { lot: TradesheetLot }) => (
    <div className="text-right">
        <div className="text-xl font-semibold tabular-nums">{lot.left ?? "?"}</div>
        <div className="text-muted-foreground text-xs tabular-nums">left, {lot.sold} sold</div>
    </div>
)

/** All purchase lots, or with `review` only those whose comment disagrees with their sales. */
export function LotsView({ review = false, onOpenLot }: { review?: boolean; onOpenLot: OpenLot }) {
    const api = useTradesheetImportApi()
    const { q, metal, offset, setOffset, bar } = useListFilters()
    const [inStock, setInStock] = useState(false)
    const view: TradesheetLotView = review ? "REVIEW" : inStock ? "IN_STOCK" : "ALL"
    const list = useQuery({
        queryKey: queryKeys.tradesheets.lots(view, q, metal, offset),
        queryFn: () => api.lots({ view, q: q || undefined, metal: metal || undefined, limit: PAGE, offset }),
        placeholderData: (prev) => prev,
    })
    return (
        <div className="space-y-4">
            {bar(
                !review && (
                    <label className="flex items-center gap-2 text-sm">
                        <input
                            type="checkbox"
                            checked={inStock}
                            onChange={(e) => {
                                setInStock(e.target.checked)
                                setOffset(0)
                            }}
                        />
                        Only lots with items left
                    </label>
                ),
            )}
            {review && (
                <p className="text-muted-foreground text-sm">
                    Lots where the sheet's "N sold" comment and the sales naming the lot do not agree. Correct the sheet and import the month again.
                </p>
            )}
            <Card>
                <CardContent className="pt-2">
                    {!list.data?.rows.length ? (
                        <Empty loading={list.isLoading} failed={list.isError}>
                            {q || metal || inStock ? "No lot matches." : review ? "Nothing to review." : "No purchase lots imported yet."}
                        </Empty>
                    ) : (
                        <ul className="divide-y">
                            {list.data.rows.map((l) => (
                                <li key={l.id}>
                                    <button
                                        type="button"
                                        className="hover:bg-muted/50 focus-visible:ring-ring flex w-full items-start justify-between gap-4 rounded-md py-3 outline-none focus-visible:ring-2"
                                        onClick={() => onOpenLot(l.id)}
                                    >
                                        <LotSummary lot={l} />
                                        <Left lot={l} />
                                    </button>
                                </li>
                            ))}
                        </ul>
                    )}
                    <Pager total={list.data?.total ?? 0} offset={offset} onOffset={setOffset} />
                </CardContent>
            </Card>
        </div>
    )
}

/** One lot, what is left of it and the sales that took from it. */
export function LotPanel({ id, onClose }: { id: number | null; onClose: () => void }) {
    const api = useTradesheetImportApi()
    // The last lot opened stays on screen while the panel slides shut.
    const [shown, setShown] = useState(id)
    if (id !== null && id !== shown) setShown(id)
    const detail = useQuery({
        queryKey: queryKeys.tradesheets.lot(shown ?? 0),
        queryFn: () => api.lot(shown!),
        enabled: shown !== null,
    })
    const data = detail.data
    return (
        <Sheet open={id !== null} onOpenChange={(open) => !open && onClose()}>
            <SheetContent className="w-full gap-0 overflow-y-auto sm:max-w-xl">
                <SheetHeader>
                    <SheetTitle>Purchase lot</SheetTitle>
                    <SheetDescription>What was bought, what is left and the sales that took from it.</SheetDescription>
                </SheetHeader>
                <div className="space-y-4 px-4 pb-6">
                    {!data ? (
                        <Empty loading={detail.isLoading} failed={detail.isError}>
                            Lot not found.
                        </Empty>
                    ) : (
                        <>
                            <div className="flex items-start justify-between gap-4">
                                <LotSummary lot={data.lot} />
                                <Left lot={data.lot} />
                            </div>
                            <div>
                                <h3 className="text-sm font-medium">Sales from this lot ({data.sales.length})</h3>
                                {data.sales.length === 0 ? (
                                    <p className="text-muted-foreground py-3 text-sm">No imported sale names this lot.</p>
                                ) : (
                                    <ul className="divide-y">
                                        {data.sales.map((s) => (
                                            <SaleLine key={s.id} sale={s} />
                                        ))}
                                    </ul>
                                )}
                            </div>
                        </>
                    )}
                </div>
            </SheetContent>
        </Sheet>
    )
}
