import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import { COLLECTION_CHECK_LABELS, COLLECTION_CHECKS, collectionStage, type CollectionCheck, type CollectionCheckItem, type OrderRow } from "@goldilocks/shared-types"
import { useOrdersApi } from "@/api/orders.api"
import { queryKeys } from "@/lib/query-keys"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Skeleton } from "@/components/ui/skeleton"
import { cn } from "@/lib/utils"

/** Why an order is not ready yet. */
const waiting = (r: OrderRow) => {
    if (r.lifecycle === "ARRIVED") return "Arrived, not yet allocated"
    if (r.lifecycle === "ORDERED") return "With the supplier"
    return r.source === "NEEDS_ORDER" ? "Paid, needs ordering" : "Paid, not yet allocated"
}
/** How far back the order list looks. Mirrors WINDOW_DAYS in the API's orders.service.ts. */
const WINDOW_DAYS = 120
const NEARNESS: Partial<Record<OrderRow["lifecycle"], number>> = { ARRIVED: 0, ORDERED: 1, PAID: 2 }
const oldestFirst = (a: OrderRow, b: OrderRow) => (a.date ?? "").localeCompare(b.date ?? "") || a.id - b.id
const day = (iso: string | null) => (iso ? new Date(`${iso}T00:00:00`).toLocaleDateString("en-IE", { day: "numeric", month: "short" }) : "no date")

/**
 * What can be handed over now, with the bag-ready checklist, and what is on the way. Orders have no collection date,
 * so the oldest sale comes first. Ticks are shared by everyone who can see orders.
 */
export function CollectionsBoard({ rows, loading, failed, onOpen }: { rows: OrderRow[]; loading: boolean; failed: boolean; onOpen: (r: OrderRow) => void }) {
    const api = useOrdersApi()
    const qc = useQueryClient()
    const checks = useQuery({ queryKey: queryKeys.orders.collectionChecks, queryFn: api.collectionChecks, refetchInterval: 60_000 })
    const set = useMutation({
        mutationFn: (v: { id: number; item: CollectionCheckItem; done: boolean }) => api.setCollectionCheck(v.id, { item: v.item, done: v.done }),
        onSuccess: (saved, v) => qc.setQueryData<CollectionCheck[]>(queryKeys.orders.collectionChecks, (old = []) => [...old.filter((c) => c.tradeId !== v.id), ...saved]),
        onError: (e: Error) => toast.error(e.message),
    })

    if (loading) return <Skeleton className="h-64 w-full" />
    // Never read a failed load as "nothing is waiting".
    if (failed && rows.length === 0) return <p role="alert" className="bg-card text-destructive rounded-xl border p-6 text-center text-sm">The collections could not be loaded. This does not mean nothing is waiting.</p>

    const ticked = new Map((checks.data ?? []).map((c) => [`${c.tradeId}:${c.item}`, c]))
    const isBagReady = (r: OrderRow) => COLLECTION_CHECKS.every((item) => ticked.has(`${r.id}:${item}`))
    const ready = rows.filter((r) => collectionStage(r) === "READY").sort(oldestFirst)
    const coming = rows.filter((r) => collectionStage(r) === "COMING").sort((a, b) => (NEARNESS[a.lifecycle] ?? 9) - (NEARNESS[b.lifecycle] ?? 9) || oldestFirst(a, b))

    return (
        <div className="space-y-4">
            {failed && <p role="alert" className="text-destructive text-xs">The orders could not be refreshed, so this list may be out of date.</p>}
            <p className="text-muted-foreground text-xs">
                Covers orders sold in the last {WINDOW_DAYS} days, or with a sheet update still open. Older uncollected orders are not listed here.
                {rows.length >= 500 && " Only the newest 500 open orders are included; in the Orders tab, search or pick a queue to find the others."}
            </p>
            <section aria-label="Ready to collect" className="space-y-2">
                <h2 className="text-sm font-semibold">
                    Ready to collect <span className="text-muted-foreground font-normal tabular-nums">· {ready.length}{checks.data ? ` · ${ready.filter(isBagReady).length} bag ready` : ""}</span>
                </h2>
                {checks.isError && <p role="alert" className="text-destructive text-xs">{checks.data ? "The checklist could not be refreshed, so ticks may be out of date and cannot be changed for now." : "The checklist could not be loaded, so it cannot be ticked."}</p>}
                {ready.length === 0 && <p className="bg-card text-muted-foreground rounded-xl border p-4 text-center text-xs">Nothing is waiting to be collected.</p>}
                <ul className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
                    {ready.map((r) => (
                        <li key={r.id} className={cn("bg-card space-y-2 rounded-xl border p-3 text-sm", checks.data && isBagReady(r) && "border-primary")}>
                            <OrderHeading row={r} badge={checks.data && isBagReady(r) ? "Bag ready" : null} />
                            <fieldset className="space-y-1">
                                <legend className="sr-only">Bag checklist for {r.client}, {r.reference}</legend>
                                {COLLECTION_CHECKS.map((item) => {
                                    const c = ticked.get(`${r.id}:${item}`)
                                    return (
                                        <label key={item} className="flex min-h-8 items-center gap-2">
                                            <Checkbox checked={!!c} disabled={!checks.data || checks.isError || (set.isPending && set.variables.id === r.id)} onCheckedChange={(v) => set.mutate({ id: r.id, item, done: v === true })} />
                                            <span title={c ? `Ticked by ${c.by}` : undefined}>{COLLECTION_CHECK_LABELS[item]}</span>
                                        </label>
                                    )
                                })}
                            </fieldset>
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="text-muted-foreground text-xs">{r.openTasks ? `${r.openTasks} sheet update${r.openTasks > 1 ? "s" : ""} still open` : ""}</span>
                                <Button size="sm" variant="outline" onClick={() => onOpen(r)}>Open order</Button>
                            </div>
                        </li>
                    ))}
                </ul>
            </section>
            <section aria-label="Coming up" className="space-y-2">
                <h2 className="text-sm font-semibold">
                    Coming up <span className="text-muted-foreground font-normal tabular-nums">· {coming.length}</span>
                </h2>
                {coming.length === 0 ? (
                    <p className="bg-card text-muted-foreground rounded-xl border p-4 text-center text-xs">No paid orders on the way.</p>
                ) : (
                    <ul className="bg-card divide-y rounded-xl border">
                        {coming.map((r) => (
                            <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 p-3 text-sm">
                                <div className="min-w-0 flex-1 basis-52">
                                    <OrderHeading row={r} badge={null} />
                                </div>
                                <span className="text-muted-foreground text-xs">{waiting(r)}</span>
                                <Button size="sm" variant="outline" onClick={() => onOpen(r)}>Open order</Button>
                            </li>
                        ))}
                    </ul>
                )}
            </section>
        </div>
    )
}

function OrderHeading({ row, badge }: { row: OrderRow; badge: string | null }) {
    return (
        <div className="min-w-0">
            <p className="flex flex-wrap items-center justify-between gap-2">
                <b className="break-words">{row.client}</b>
                {badge && <span className="bg-primary text-primary-foreground rounded-full px-2 py-0.5 text-xs font-medium">{badge}</span>}
            </p>
            <p className="break-words">{row.qty ? `${row.qty} × ` : ""}{row.product}</p>
            <p className="text-muted-foreground text-xs">{[row.reference, row.branchCode, `sold ${day(row.date)}`].filter(Boolean).join(" · ")}</p>
        </div>
    )
}
