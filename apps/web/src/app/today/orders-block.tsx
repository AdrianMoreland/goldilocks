import { useQuery } from "@tanstack/react-query"
import { Link } from "react-router-dom"
import { collectionStage, type OrderRow } from "@goldilocks/shared-types"
import { useOrdersApi } from "@/api/orders.api"
import { OrderHeading } from "@/components/orders/collections-board"
import { oldestFirst } from "@/components/orders/order-sort"
import { Empty, Section } from "@/components/section-card"
import { Skeleton } from "@/components/ui/skeleton"
import { queryKeys } from "@/lib/query-keys"

const SHOWN = 5
const when = new Intl.DateTimeFormat("en-IE", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })

/** Orders ready to collect, orders waiting for a next step, and the handover note. Needs `page.orders`. */
export function OrdersBlock() {
    return (
        <div className="grid items-start gap-4 lg:grid-cols-2">
            <Orders />
            <Handover />
        </div>
    )
}

function Orders() {
    const api = useOrdersApi()
    const list = useQuery({ queryKey: queryKeys.orders.list("all", ""), queryFn: () => api.list({ queue: "all" }), refetchInterval: 180_000 })

    if (list.isPending) return <Skeleton className="h-40" />
    // Never read a failed load as "nothing is waiting".
    if (!list.data) return <Section title="Orders"><p role="alert" className="text-destructive text-sm">The orders could not be loaded. This does not mean nothing is waiting.</p></Section>

    const { rows } = list.data
    const ready = rows.filter((r) => collectionStage(r) === "READY").sort(oldestFirst)
    const next = rows.filter((r) => collectionStage(r) !== "READY" && r.nextAction.step !== null).sort(oldestFirst)

    return (
        <>
            {list.isError && <p role="alert" className="text-destructive text-xs lg:col-span-2">The orders could not be refreshed, so these lists may be out of date.</p>}
            <OrderList title="Ready to collect" rows={ready} none="Nothing is ready to collect." />
            <OrderList title="Waiting for a next step" rows={next} none="No order is waiting for a next step." nextStep />
        </>
    )
}

function OrderList({ title, rows, none, nextStep }: { title: string; rows: OrderRow[]; none: string; nextStep?: boolean }) {
    return (
        <Section title={`${title} (${rows.length})`} touch to="/orders" linkText="Orders">
            {rows.length ? (
                <ul className="divide-y">
                    {rows.slice(0, SHOWN).map((r) => (
                        <li key={r.id}>
                            <Link to={`/orders?order=${r.id}`} className="hover:bg-muted/50 focus-visible:ring-ring block min-h-[44px] rounded-sm py-2 text-sm outline-none focus-visible:ring-2">
                                <OrderHeading row={r} badge={null} />
                                {nextStep && <p className="text-xs font-medium">{r.nextAction.label}</p>}
                            </Link>
                        </li>
                    ))}
                </ul>
            ) : (
                <Empty>{none}</Empty>
            )}
            {rows.length > SHOWN && <p className="text-muted-foreground text-xs">{rows.length - SHOWN} more on the Orders page.</p>}
        </Section>
    )
}

function Handover() {
    const api = useOrdersApi()
    const handover = useQuery({ queryKey: queryKeys.orders.handover, queryFn: api.handover })
    const note = handover.data?.handover

    return (
        <Section title="Handover note" touch to="/orders" linkText="Orders">
            {handover.isPending ? (
                <Skeleton className="h-10" />
            ) : !handover.data ? (
                <p role="alert" className="text-destructive text-sm">The handover note could not be loaded.</p>
            ) : note ? (
                <div className="space-y-1 text-sm">
                    <p className="text-muted-foreground text-xs">From {note.by} · {when.format(new Date(note.createdAt))}</p>
                    <p className="whitespace-pre-wrap wrap-anywhere">{note.note}</p>
                </div>
            ) : (
                <Empty>No handover note yet.</Empty>
            )}
        </Section>
    )
}
