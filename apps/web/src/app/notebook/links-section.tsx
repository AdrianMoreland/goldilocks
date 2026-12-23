import * as React from "react"
import { useQuery } from "@tanstack/react-query"
import { readTargetPrice, type MatchCatalogue, type ParsedNote } from "@goldilocks/shared-types"
import { useNotebookApi } from "@/api/notebook.api"
import { Button } from "@/components/ui/button"
import { useAuth } from "@/contexts/auth-context"
import { queryKeys } from "@/lib/query-keys"
import { controlClass } from "./card-fields"
import { appendLastOrder } from "./import-list"
import type { NoteSession, NoteSessionState } from "./note-session"
import { formatTarget, shortDay } from "./today-model"

/** The linked customer's orders, and the target price the note names. */
export function OrderLinks({
    session,
    state,
    parsed,
    catalogue,
}: {
    session: NoteSession
    state: NoteSessionState
    parsed: ParsedNote
    catalogue: MatchCatalogue
}) {
    const api = useNotebookApi()
    const { user } = useAuth()
    const [added, setAdded] = React.useState(false)
    const noteId = state.id
    const customerId = state.saved?.contact?.customerId ?? null
    const links = useQuery({
        queryKey: queryKeys.notebook.links(user?.id ?? "", noteId ?? 0, customerId ?? 0),
        queryFn: () => api.links(noteId!),
        enabled: noteId !== null && customerId !== null && parsed.type !== "task",
        staleTime: 60_000,
    })
    if (parsed.type === "task") return null
    const target = readTargetPrice(state.draft.text)
    const orders = customerId === null ? undefined : links.data
    const last = orders?.lastOrder

    return (
        <>
            {target && (
                <p className="text-muted-foreground text-sm">Target price: {formatTarget(target)}. Today shows when the spot gets there.</p>
            )}
            {customerId !== null && links.isError && (
                <p role="alert" className="text-destructive text-sm">Their orders could not be loaded.</p>
            )}
            {orders && (
                <section aria-label="Orders" className="flex flex-col gap-1 text-sm">
                    <h3 className="text-muted-foreground text-xs font-medium">Open orders</h3>
                    {orders.openOrders.length === 0 ? (
                        <p className="text-muted-foreground text-xs">None.</p>
                    ) : (
                        <ul className="flex flex-col gap-1 text-xs">
                            {orders.openOrders.map((o, i) => (
                                <li key={i} className="flex justify-between gap-2">
                                    <span>
                                        {[o.reference, o.quantity !== null && `${o.quantity} x ${o.product}`, o.quantity === null && o.product, o.date && shortDay(o.date)]
                                            .filter(Boolean)
                                            .join(" · ")}
                                    </span>
                                    <span className="text-muted-foreground shrink-0">{o.allocated ? "Allocated" : "Not allocated"}</span>
                                </li>
                            ))}
                        </ul>
                    )}
                    {parsed.type === "collect" && orders.openOrders.length > 0 && (
                        <p className="text-muted-foreground text-xs">This is a guide. Still check the customer safe.</p>
                    )}
                    {last && (
                        <>
                            <p className="text-xs">
                                Last order {shortDay(last.date)}: {last.lines.map((l) => `${l.quantity} x ${l.product}`).join(", ")}
                            </p>
                            <Button
                                size="sm"
                                variant="outline"
                                className="self-start"
                                disabled={added || last.lines.length === 0}
                                onClick={() => {
                                    session.change((d) => appendLastOrder(d, last, catalogue, session.getState().writtenAt))
                                    setAdded(true)
                                }}
                            >
                                {added ? "Added to the note" : "Repeat last order"}
                            </Button>
                        </>
                    )}
                </section>
            )}
        </>
    )
}

/** Gives the note to a colleague. Said plainly first: it leaves this notebook. */
export function HandOver({
    disabled,
    onHandOver,
    onClose,
}: {
    disabled?: boolean
    onHandOver: (toUserId: string) => Promise<void>
    onClose: () => void
}) {
    const api = useNotebookApi()
    const { user } = useAuth()
    const [to, setTo] = React.useState("")
    const [busy, setBusy] = React.useState(false)
    const [failed, setFailed] = React.useState(false)
    const colleagues = useQuery({
        queryKey: queryKeys.notebook.colleagues(user?.id ?? ""),
        queryFn: () => api.colleagues(),
        staleTime: 60_000,
    })

    return (
        <div className="flex w-full flex-wrap items-center justify-end gap-2">
            <span>
                {failed
                    ? "Could not hand the note over. Try again."
                    : colleagues.isError
                      ? "Could not load your colleagues."
                      : colleagues.data?.length === 0
                        ? "No colleague can use the notebook yet."
                        : "The note will leave your notebook."}
            </span>
            <select aria-label="Colleague" className={controlClass} value={to} onChange={(e) => setTo(e.target.value)}>
                <option value="">Choose a colleague</option>
                {colleagues.data?.map((c) => (
                    <option key={c.id} value={c.id}>
                        {c.name}
                    </option>
                ))}
            </select>
            <Button
                size="sm"
                disabled={disabled || busy || !to}
                onClick={() => {
                    setBusy(true)
                    setFailed(false)
                    onHandOver(to).catch(() => {
                        setBusy(false)
                        setFailed(true)
                    })
                }}
            >
                Hand over
            </Button>
            <Button size="sm" variant="ghost" onClick={onClose}>
                Cancel
            </Button>
        </div>
    )
}
