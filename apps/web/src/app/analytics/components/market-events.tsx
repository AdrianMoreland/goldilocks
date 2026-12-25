import { useState, type FormEvent } from "react"
import { MarketEventInputSchema, type MarketEvent } from "@goldilocks/shared-types"
import { useMarketEvents } from "@/api/market-events.api"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { TabError } from "../tabs/tab-error"
import { ChartCard, Empty, TabSkeleton } from "./kit"

const fullDay = new Intl.DateTimeFormat("en-IE", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })
const dayText = (iso: string) => fullDay.format(new Date(`${iso}T00:00:00Z`))
/** Today as the person at the desk sees it, YYYY-MM-DD. */
const localToday = () => new Intl.DateTimeFormat("en-CA").format(new Date())

/** Market events typed in by staff: what is coming up, and on request what has passed. */
export function MarketEvents() {
    const { list, add, remove } = useMarketEvents()
    const [adding, setAdding] = useState(false)
    const [showPast, setShowPast] = useState(false)

    const today = localToday()
    const events = list.data ?? []
    const upcoming = events.filter((e) => e.date >= today)
    const past = events.filter((e) => e.date < today).reverse()

    return (
        <ChartCard
            title="Market events"
            description="Dates to watch, entered by staff. Everyone who sees this tab can add and remove them."
            action={!adding && <Button variant="outline" size="sm" className="h-8 text-xs" disabled={!list.isSuccess} onClick={() => setAdding(true)}>Add event</Button>}
        >
            {adding && <AddEvent saving={add.isPending} onCancel={() => setAdding(false)} onSave={(body) => add.mutate(body, { onSuccess: () => setAdding(false) })} />}
            {list.isPending ? (
                <TabSkeleton />
            ) : list.isError ? (
                <TabError onRetry={() => void list.refetch()} />
            ) : (
                <>
                    {upcoming.length === 0 ? (
                        <Empty>No upcoming events.</Empty>
                    ) : (
                        <EventList label="Upcoming events" events={upcoming} today={today} busy={remove.isPending} onRemove={remove.mutate} />
                    )}
                    {past.length > 0 && (
                        <Button variant="ghost" size="sm" className="h-8 px-2 text-xs" aria-expanded={showPast} onClick={() => setShowPast(!showPast)}>
                            {showPast ? "Hide past events" : `Show past events (${past.length})`}
                        </Button>
                    )}
                    {showPast && past.length > 0 && <EventList label="Past events" events={past} today={today} busy={remove.isPending} onRemove={remove.mutate} />}
                </>
            )}
        </ChartCard>
    )
}

function EventList({ label, events, today, busy, onRemove }: { label: string; events: MarketEvent[]; today: string; busy: boolean; onRemove: (id: number) => void }) {
    const [confirming, setConfirming] = useState<number | null>(null)
    return (
        <ul aria-label={label} className="max-h-96 divide-y overflow-auto text-sm">
            {events.map((e) => (
                <li key={e.id} className="flex flex-wrap items-start justify-between gap-2 py-2">
                    <div className="min-w-0 flex-1 basis-52">
                        <div className="text-muted-foreground text-xs tabular-nums">
                            {dayText(e.date)}
                            {e.date === today && <span className="text-foreground font-medium"> · Today</span>}
                        </div>
                        <div className="font-medium break-words">{e.title}</div>
                        {e.note && <p className="text-xs break-words whitespace-pre-wrap">{e.note}</p>}
                        <div className="text-muted-foreground text-xs break-all">Added by {e.createdBy}</div>
                    </div>
                    {confirming === e.id ? (
                        <span className="flex gap-2">
                            <Button variant="outline" size="sm" className="h-8 text-xs" onClick={() => setConfirming(null)}>Keep</Button>
                            <Button variant="destructive" size="sm" className="h-8 text-xs" disabled={busy} onClick={() => onRemove(e.id)}>Yes, remove it</Button>
                        </span>
                    ) : (
                        <Button variant="ghost" size="sm" className="h-8 text-xs" aria-label={`Remove ${e.title}`} onClick={() => setConfirming(e.id)}>Remove</Button>
                    )}
                </li>
            ))}
        </ul>
    )
}

function AddEvent({ saving, onSave, onCancel }: { saving: boolean; onSave: (body: { date: string; title: string; note: string }) => void; onCancel: () => void }) {
    const [date, setDate] = useState("")
    const [title, setTitle] = useState("")
    const [note, setNote] = useState("")
    const parsed = MarketEventInputSchema.safeParse({ date, title, note })
    const submit = (e: FormEvent) => {
        e.preventDefault()
        if (parsed.success && !saving) onSave(parsed.data)
    }
    return (
        <form onSubmit={submit} className="space-y-3 rounded-md border p-3">
            <div className="grid gap-3 sm:grid-cols-[10rem_1fr]">
                <div className="space-y-1.5">
                    <Label htmlFor="me-date">Date</Label>
                    <Input id="me-date" type="date" min="2000-01-01" max="2100-12-31" value={date} onChange={(e) => setDate(e.target.value)} />
                </div>
                <div className="space-y-1.5">
                    <Label htmlFor="me-title">Event</Label>
                    <Input id="me-title" maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} />
                </div>
            </div>
            <div className="space-y-1.5">
                <Label htmlFor="me-note">Note (optional)</Label>
                <Textarea id="me-note" rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
            </div>
            <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" size="sm" disabled={saving} onClick={onCancel}>Cancel</Button>
                <Button type="submit" size="sm" disabled={!parsed.success || saving}>{saving ? "Saving…" : "Save event"}</Button>
            </div>
        </form>
    )
}
