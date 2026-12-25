import { useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import {
    LIVE_BRANCH_NAMES,
    ORDER_REQUEST_LIST_LIMIT,
    ORDER_REQUEST_STAFF_NOTE_MAX,
    ORDER_REQUEST_STATUSES,
    ORDER_REQUEST_STATUS_LABELS,
    type OrderRequestStatus,
    type StaffOrderRequest,
    type UpdateOrderRequest,
} from "@goldilocks/shared-types"
import { useOrderRequestsApi } from "@/api/order-requests.api"
import { queryKeys } from "@/lib/query-keys"
import { BaseLayout } from "@/components/layouts/base-layout"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { Textarea } from "@/components/ui/textarea"

const select = "border-input bg-background h-9 rounded-md border px-2 text-sm"
const euro = new Intl.NumberFormat("en-IE", { style: "currency", currency: "EUR" })
const when = (iso: string) => new Date(iso).toLocaleString("en-IE", { dateStyle: "medium", timeStyle: "short" })
const BRANCHES: Record<string, string> = LIVE_BRANCH_NAMES
const PAYMENTS: Record<string, string> = { bank: "Bank transfer", card: "Card", cash: "Cash" }

/** Website order requests waiting on staff. Nothing here sends anything to the customer. */
export default function OrderRequestsPage() {
    const api = useOrderRequestsApi()
    const { data, isLoading, isError } = useQuery({ queryKey: queryKeys.orderRequests.list, queryFn: api.list })
    // "open" = new and contacted.
    const [filter, setFilter] = useState<OrderRequestStatus | "open" | "all">("open")
    const rows = (data?.requests ?? []).filter(
        (r) => filter === "all" || (filter === "open" ? r.status === "new" || r.status === "contacted" : r.status === filter),
    )

    return (
        <BaseLayout title="Order requests" description="Orders asked for on the website. Nothing here emails or charges the customer.">
            <div className="mx-auto w-full max-w-4xl space-y-4 p-4 md:p-6">
                {data && !data.savingEnabled && (
                    <p className="bg-muted rounded-lg border p-3 text-sm" role="status">
                        <strong>Saving website order requests is switched off.</strong> Nothing sent from the website is kept, so no new
                        requests will appear here.
                    </p>
                )}
                {isLoading ? (
                    <Skeleton className="h-40" />
                ) : isError || !data ? (
                    <p className="text-destructive text-sm">The requests could not be loaded. Reload the page to try again.</p>
                ) : (
                    <>
                        <div className="flex flex-wrap items-center gap-3">
                            <select className={select} value={filter} onChange={(e) => setFilter(e.target.value as typeof filter)} aria-label="Show">
                                <option value="open">Open (new and contacted)</option>
                                <option value="all">All</option>
                                {ORDER_REQUEST_STATUSES.map((s) => (
                                    <option key={s} value={s}>
                                        {ORDER_REQUEST_STATUS_LABELS[s]}
                                    </option>
                                ))}
                            </select>
                            <span className="text-muted-foreground text-sm tabular-nums">{rows.length} shown</span>
                            {data.requests.length === ORDER_REQUEST_LIST_LIMIT && (
                                <span className="text-muted-foreground text-xs">Only the newest {ORDER_REQUEST_LIST_LIMIT} are listed.</span>
                            )}
                        </div>
                        {rows.length === 0 ? (
                            <p className="text-muted-foreground rounded-lg border p-6 text-center text-sm">
                                {data.requests.length === 0 ? "There are no order requests." : "No requests with this status."}
                            </p>
                        ) : (
                            <ul className="space-y-3">
                                {rows.map((r) => (
                                    <RequestCard key={r.id} request={r} />
                                ))}
                            </ul>
                        )}
                    </>
                )}
            </div>
        </BaseLayout>
    )
}

function RequestCard({ request: r }: { request: StaffOrderRequest }) {
    const api = useOrderRequestsApi()
    const qc = useQueryClient()
    // Null until edited, so a refetched note is not overwritten by what was first shown.
    const [draft, setDraft] = useState<string | null>(null)
    const note = draft ?? r.staffNote
    const save = useMutation({
        mutationFn: (body: UpdateOrderRequest) => api.update(r.id, body),
        onSuccess: async (_saved, body) => {
            await qc.invalidateQueries({ queryKey: queryKeys.orderRequests.list })
            if (body.staffNote !== undefined) setDraft(null)
            toast.success("Saved")
        },
        onError: (e: Error) => toast.error(e.message),
    })

    return (
        <li className="bg-card space-y-3 rounded-xl border p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                    <p className="font-medium break-words">{r.name}</p>
                    <p className="text-muted-foreground text-xs tabular-nums">
                        <span className="font-mono">{r.reference}</span> · {when(r.createdAt)} · {BRANCHES[r.branch] ?? r.branch}
                    </p>
                </div>
                <select
                    className={select}
                    value={r.status}
                    disabled={save.isPending}
                    onChange={(e) => save.mutate({ status: e.target.value as OrderRequestStatus })}
                    aria-label={`Status of ${r.reference}`}
                >
                    {ORDER_REQUEST_STATUSES.map((s) => (
                        <option key={s} value={s}>
                            {ORDER_REQUEST_STATUS_LABELS[s]}
                        </option>
                    ))}
                </select>
            </div>
            <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
                <a className="underline underline-offset-2 break-all" href={`mailto:${r.email}`}>
                    {r.email}
                </a>
                <a className="underline underline-offset-2" href={`tel:${r.phone.replace(/[^+\d]/g, "")}`}>
                    {r.phone}
                </a>
                <span>{PAYMENTS[r.paymentMethod] ?? r.paymentMethod}</span>
            </p>
            <ul className="divide-y border-y text-sm">
                {r.lines.map((line) => (
                    <li key={line.productId} className="flex justify-between gap-3 py-1.5">
                        <span className="min-w-0 break-words">
                            {line.quantity} × {line.name}
                            <span className="text-muted-foreground tabular-nums"> at {euro.format(line.unitPrice)}</span>
                        </span>
                        <span className="tabular-nums">{euro.format(line.lineTotal)}</span>
                    </li>
                ))}
            </ul>
            <p className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <span className="text-muted-foreground text-xs">Indicative, as priced when sent. No payment fee included.</span>
                <span className="flex items-center gap-2">
                    {r.pricesStale && <Badge variant="outline">prices were stale</Badge>}
                    <span className="font-medium tabular-nums">{euro.format(r.indicativeTotal)}</span>
                </span>
            </p>
            {r.notes && (
                <p className="text-sm break-words whitespace-pre-wrap">
                    <span className="text-muted-foreground">Customer wrote: </span>
                    {r.notes}
                </p>
            )}
            <div className="space-y-2">
                <Textarea
                    rows={2}
                    value={note}
                    maxLength={ORDER_REQUEST_STAFF_NOTE_MAX}
                    onChange={(e) => setDraft(e.target.value)}
                    placeholder="Staff note (the customer never sees it)"
                    aria-label={`Staff note for ${r.reference}`}
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-muted-foreground text-xs break-all">
                        {r.updatedAt && `Last changed ${when(r.updatedAt)} by ${r.updatedBy}`}
                    </span>
                    <Button size="sm" variant="outline" className="cursor-pointer" disabled={save.isPending || note.trim() === r.staffNote} onClick={() => save.mutate({ staffNote: note })}>
                        Save note
                    </Button>
                </div>
            </div>
        </li>
    )
}
