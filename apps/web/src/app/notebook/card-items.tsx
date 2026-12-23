import * as React from "react"
import { X } from "lucide-react"
import type { NoteDue, NoteProduct, ParsedNote, Product } from "@goldilocks/shared-types"
import { Button } from "@/components/ui/button"
import { controlClass, CopyButton } from "./card-fields"
import { RecapLink } from "./recap-link"
import { useStockLines } from "./use-stock"
import { useDay } from "./use-day"
import { correctItem, formatDue, isCompleteDay, isoToDue, mergeTasks } from "./note-model"
import type { NoteSession, NoteSessionState } from "./note-session"

const METALS = ["GOLD", "SILVER", "PLATINUM", "PALLADIUM"] as const
const METAL_LABELS = { GOLD: "Gold", SILVER: "Silver", PLATINUM: "Platinum", PALLADIUM: "Palladium" }

function ProductRow({
    item,
    products,
    buyback,
    stock,
    onChange,
}: {
    /** "Dublin: 4 in stock", for those allowed to see stock. */
    stock: string | null
    item: NoteProduct
    products: readonly Product[]
    buyback: boolean
    onChange: (change: Parameters<typeof correctItem>[2]) => void
}) {
    const current = products.find((p) => p.id === item.productId)
    const choices = products.filter((p) => p.metalType === item.metal)
    const pick = (product: Product | undefined) =>
        onChange(product ? { productId: product.id, label: product.name } : { productId: null })

    return (
        <li className="border-border flex flex-col gap-1 border-b pb-2 last:border-b-0 last:pb-0">
            <div className="flex items-center gap-2">
                <input
                    type="number"
                    min={1}
                    max={10000}
                    aria-label={`Quantity of ${item.label}`}
                    className={`${controlClass} w-16 tabular-nums`}
                    value={item.quantity}
                    onChange={(e) => {
                        const quantity = Math.floor(Number(e.target.value))
                        if (quantity >= 1 && quantity <= 10000) onChange({ quantity })
                    }}
                />
                <select
                    aria-label={`Product for ${item.raw}`}
                    className={`${controlClass} flex-1`}
                    value={item.productId ?? ""}
                    onChange={(e) => pick(products.find((p) => p.id === Number(e.target.value)))}
                >
                    {!current && <option value={item.productId ?? ""}>{item.productId ? item.label : `${item.label}: which product?`}</option>}
                    {choices.map((p) => (
                        <option key={p.id} value={p.id}>
                            {p.name}
                        </option>
                    ))}
                </select>
                <CopyButton value={current?.name ?? item.label} label={current?.name ?? item.label} />
                <Button size="icon" variant="ghost" title="Remove product" aria-label={`Remove ${item.label}`} onClick={() => onChange({ removed: true })}>
                    <X className="size-4" />
                </Button>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-sm">
                <select
                    aria-label={`Metal of ${item.label}`}
                    className={controlClass}
                    value={item.metal}
                    onChange={(e) => {
                        const metal = e.target.value as NoteProduct["metal"]
                        // The same weight and kind in the other metal, or ask.
                        const same = current && products.find((p) => p.metalType === metal && p.weight === current.weight && p.category === current.category)
                        onChange({ metal, productId: same?.id ?? null, ...(same ? { label: same.name } : {}) })
                    }}
                >
                    {METALS.map((m) => (
                        <option key={m} value={m}>
                            {METAL_LABELS[m]}
                        </option>
                    ))}
                </select>
                <label className="flex items-center gap-1">
                    <span className="text-muted-foreground text-xs font-medium">{buyback ? "Discount %" : "Premium %"}</span>
                    <input
                        type="number"
                        min={0}
                        max={1000}
                        step={0.1}
                        placeholder="usual"
                        className={`${controlClass} w-24 tabular-nums`}
                        value={item.percent ?? ""}
                        onChange={(e) => onChange({ percent: e.target.value === "" ? null : Number(e.target.value) })}
                    />
                </label>
            </div>
            {stock && <p className="text-muted-foreground text-xs tabular-nums">{stock}</p>}
            {item.question && <p className="text-muted-foreground text-xs">{item.question}</p>}
        </li>
    )
}

export function CardProducts({
    session,
    parsed,
    products,
}: {
    session: NoteSession
    parsed: ParsedNote
    products: readonly Product[]
}) {
    const buyback = parsed.type === "buyback"
    const stockFor = useStockLines(buyback ? [] : parsed.products.flatMap((p) => (p.productId ? [p.productId] : [])))
    if (parsed.products.length === 0) return null
    return (
        <ul aria-label="Products" className="flex flex-col gap-2">
            {parsed.products.map((item) => (
                <ProductRow
                    key={item.key}
                    item={item}
                    products={products}
                    buyback={buyback}
                    stock={item.productId ? stockFor(item.productId) : null}
                    onChange={(change) => session.change((d) => ({ corrections: correctItem(d.corrections, item.key, change) }))}
                />
            ))}
        </ul>
    )
}

/** Keeps what is being typed on screen and reports only a whole day, or an emptied field. */
function DayInput({ label, value, onPick }: { label: string; value: string; onPick: (day: string) => void }) {
    const [typed, setTyped] = React.useState(value)
    const [shown, setShown] = React.useState(value)
    if (shown !== value) {
        setShown(value)
        setTyped(value)
    }
    return (
        <input
            type="date"
            aria-label={label}
            className={`${controlClass} h-8 text-xs`}
            value={typed}
            onChange={(e) => {
                const day = e.target.value
                setTyped(day)
                if (!day || isCompleteDay(day)) onPick(day)
            }}
            onBlur={() => setTyped(value)}
        />
    )
}

export function CardTodos({ session, state, parsed }: { session: NoteSession; state: NoteSessionState; parsed: ParsedNote }) {
    const { draft } = state
    useDay()
    const rows = mergeTasks(parsed.todos, draft.tasks, draft.ticks, draft.corrections)
    if (rows.length === 0) return null

    const setDue = (key: string, due: NoteDue | null) =>
        session.change((d) => ({ corrections: correctItem(d.corrections, key, { due }) }))

    return (
        <div className="flex flex-col gap-1">
            <h3 className="text-muted-foreground text-xs font-medium">To do</h3>
            <ul className="flex flex-col gap-2">
                {rows.map((row) => {
                    const due = isoToDue(row.dueAt)
                    return (
                        <li key={row.key} className="border-border flex flex-col gap-1 border-b pb-2 last:border-b-0 last:pb-0">
                            <div className="flex items-start gap-2">
                                <label className="flex min-w-0 flex-1 items-start gap-2 text-sm">
                                    <input
                                        type="checkbox"
                                        className="accent-primary mt-0.5 size-4 shrink-0"
                                        checked={row.done}
                                        onChange={(e) => {
                                            const done = e.target.checked
                                            session.change((d) => ({ ticks: { ...d.ticks, [row.key]: done } }))
                                        }}
                                    />
                                    <span className={row.done ? "text-muted-foreground break-words line-through" : "break-words"}>{row.text}</span>
                                </label>
                                {due && <span className="text-muted-foreground shrink-0 text-xs tabular-nums">{formatDue(due)}</span>}
                                <RecapLink task={row.text} />
                                <Button
                                    size="icon"
                                    variant="ghost"
                                    className="size-6 shrink-0"
                                    title="Not a to-do"
                                    aria-label={`Remove to-do ${row.text}`}
                                    onClick={() => session.change((d) => ({ corrections: correctItem(d.corrections, row.key, { removed: true }) }))}
                                >
                                    <X className="size-3.5" />
                                </Button>
                            </div>
                            <div className="flex items-center gap-2 pl-6">
                                <DayInput
                                    label={`Day for ${row.text}`}
                                    value={due?.date ?? ""}
                                    onPick={(date) => setDue(row.key, date ? { date, time: due?.time ?? null } : null)}
                                />
                                <input
                                    type="time"
                                    aria-label={`Time for ${row.text}`}
                                    className={`${controlClass} h-8 text-xs`}
                                    value={due?.time ?? ""}
                                    disabled={!due}
                                    onChange={(e) => due && setDue(row.key, { date: due.date, time: e.target.value || null })}
                                />
                            </div>
                        </li>
                    )
                })}
            </ul>
        </div>
    )
}
