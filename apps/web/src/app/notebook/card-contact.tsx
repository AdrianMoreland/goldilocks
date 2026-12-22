import * as React from "react"
import type { NotebookContact, NotebookCustomer, ParsedNote } from "@goldilocks/shared-types"
import { useNotebookApi } from "@/api/notebook.api"
import { Button } from "@/components/ui/button"
import { controlClass, CopyButton, Field } from "./card-fields"
import type { NoteSession, NoteSessionState } from "./note-session"

const FIELDS = [
    { key: "name", label: "Name", type: "text", max: 200 },
    { key: "email", label: "Email", type: "email", max: 254 },
    { key: "phone", label: "Phone", type: "tel", max: 40 },
] as const

const lastOrder = (c: NotebookCustomer) =>
    [
        c.lastOrder ? `last order ${new Date(c.lastOrder).toLocaleDateString("en-IE", { day: "numeric", month: "short", year: "numeric" })}` : "no orders yet",
        c.openOrders ? `${c.openOrders} open` : null,
    ]
        .filter(Boolean)
        .join(", ")

/**
 * Asked a moment after typing stops. Held in component state only: nothing about a customer is cached, stored or put
 * in an address.
 */
function useLookup<T>(key: string, find: () => Promise<T[]>): T[] {
    const [result, setResult] = React.useState<{ key: string; rows: T[] }>({ key: "", rows: [] })
    const latest = React.useRef(find)
    React.useEffect(() => {
        latest.current = find
    })
    React.useEffect(() => {
        if (!key) return
        let live = true
        const timer = setTimeout(() => {
            latest.current().then(
                (rows) => live && setResult({ key, rows }),
                () => {},
            )
        }, 400)
        return () => {
            live = false
            clearTimeout(timer)
        }
    }, [key])
    return result.key === key ? result.rows : []
}

export function CardContact({
    session,
    state,
    parsed,
    onShowContact,
}: {
    session: NoteSession
    state: NoteSessionState
    parsed: ParsedNote
    onShowContact: (contact: NotebookContact) => void
}) {
    const api = useNotebookApi()
    const { draft, saved } = state
    const linked = saved?.customer ?? null
    const name = parsed.name?.trim() ?? ""
    const phone = parsed.phone?.trim().slice(0, 40) ?? ""
    const email = parsed.email?.trim().slice(0, 254) ?? ""

    const asked = !linked && name.length >= 2 && draft.corrections.noCustomer !== name.slice(0, 500)
    const customers = useLookup(asked ? name.slice(0, 80) : "", () => api.findCustomers(name.slice(0, 80)))
    const known = useLookup(phone || email ? `${phone}|${email}` : "", () =>
        api.findContacts({ ...(phone ? { phone } : {}), ...(email ? { email } : {}) }),
    ).find((c) => c.id !== saved?.contact?.id && c.name && c.name !== name)

    const correct = (values: Record<string, string | null>) =>
        session.change((d) => ({ corrections: { ...d.corrections, ...values } }))

    return (
        <div className="flex flex-col gap-2">
            {FIELDS.map(({ key, label, type, max }) => (
                <div key={key} className="flex items-end gap-2">
                    <Field label={label} className="flex-1">
                        <input
                            type={type}
                            maxLength={max}
                            className={controlClass}
                            value={parsed[key] ?? ""}
                            autoComplete="off"
                            onChange={(e) => correct({ [key]: e.target.value || null })}
                        />
                    </Field>
                    {key !== "name" && parsed[key] && <CopyButton value={parsed[key]} label={label.toLowerCase()} />}
                </div>
            ))}

            {known && (
                <div className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="min-w-0 flex-1">
                        Seen before: <strong className="font-semibold">{known.name}</strong>
                    </span>
                    <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                            session.change((d) => ({
                                contactId: known.id,
                                corrections: {
                                    ...d.corrections,
                                    name: known.name,
                                    ...(known.email ? { email: known.email } : {}),
                                    ...(known.phone ? { phone: known.phone } : {}),
                                },
                            }))
                        }
                    >
                        Use
                    </Button>
                </div>
            )}

            {linked ? (
                <div className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="min-w-0 flex-1">
                        Customer: <strong className="font-semibold">{linked.name}</strong>
                        <span className="text-muted-foreground"> ({lastOrder(linked)})</span>
                    </span>
                    <Button size="sm" variant="outline" onClick={() => session.change(() => ({ customerId: null }))}>
                        Unlink
                    </Button>
                </div>
            ) : (
                customers.length > 0 && (
                    <div className="border-border flex flex-col gap-1 rounded-md border p-2 text-sm">
                        <span className="text-muted-foreground text-xs font-medium">Existing customer?</span>
                        {customers.slice(0, 3).map((c) => (
                            <div key={c.id} className="flex items-center gap-2">
                                <span className="min-w-0 flex-1">
                                    {c.name}
                                    <span className="text-muted-foreground"> ({lastOrder(c)})</span>
                                </span>
                                <Button size="sm" variant="outline" onClick={() => session.change(() => ({ customerId: c.id }))}>
                                    Link
                                </Button>
                            </div>
                        ))}
                        <Button size="sm" variant="ghost" className="self-start" onClick={() => correct({ noCustomer: name.slice(0, 500) })}>
                            No
                        </Button>
                    </div>
                )
            )}

            {saved?.contact && (
                <button type="button" className="text-muted-foreground hover:text-foreground self-start text-xs underline" onClick={() => onShowContact(saved.contact!)}>
                    All notes for this person
                </button>
            )}
        </div>
    )
}
