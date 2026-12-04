import { useState } from "react"
import { ShieldCheck } from "lucide-react"
import { ChartCard, Empty, KpiRow, TabSkeleton } from "@/app/analytics/components/kit"
import { CalendarHeatmap, Columns, Donut, RankedBars, TimeLine, WeekHourHeatmap } from "@/app/analytics/components/charts"
import { FlipButton } from "@/app/analytics/components/flip"
import { type Range } from "@/app/analytics/components/range"
import { dayLabel, fmt } from "@/app/analytics/format"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { TabError } from "@/app/analytics/tabs/tab-error"
import { useActivityOverview, useActivityPerson } from "@/api/activity.api"
import { cn } from "@/lib/utils"
import type { ActivityFeedItem as UsageEvent, ActivityOverview, ActivityPerson as UsagePerson } from "@goldilocks/shared-types"

const time = new Intl.DateTimeFormat("en-IE", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Dublin" })
const dayTime = new Intl.DateTimeFormat("en-IE", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Dublin" })
const SERIES = ["var(--chart-1)", "var(--chart-2)", "var(--chart-3)", "var(--chart-4)", "var(--chart-5)", "var(--muted-foreground)"]

function ago(iso: string | null): string {
    if (!iso) return "never"
    const m = Math.round((Date.now() - Date.parse(iso)) / 60e3)
    if (m < 2) return "just now"
    if (m < 60) return `${m} min ago`
    if (m < 24 * 60) return `${Math.round(m / 60)} h ago`
    const d = Math.round(m / 1440)
    return d === 1 ? "yesterday" : `${d} days ago`
}
/** Today: just the time; older: weekday, date and time (Dublin). */
const when = (iso: string) => (Date.now() - Date.parse(iso) < 864e5 ? time.format(new Date(iso)) : dayTime.format(new Date(iso)))
const ROLE: Record<string, string> = { ADMIN: "Admin", MANAGER: "Manager", SALES: "Sales" }
const roleLabel = (r: string) => ROLE[r] ?? r.charAt(0) + r.slice(1).toLowerCase()
const hm = (mins: number) => (mins >= 60 ? `${Math.floor(mins / 60)} h ${String(Math.round(mins % 60)).padStart(2, "0")}` : `${Math.round(mins)} min`)
const online = (p: UsagePerson) => !!p.lastSeen && Date.now() - Date.parse(p.lastSeen) < 15 * 60e3

/** Admin · Activity: who uses the app, when, where, and what they do in it. Admins only. */
export function ActivityTab({ range }: { range: Range }) {
    const q = useActivityOverview(range.preset)
    if (q.isPending) return <TabSkeleton />
    if (q.isError) return <TabError onRetry={() => void q.refetch()} />
    return <ActivityBody d={q.data} range={range} />
}

function ActivityBody({ d, range }: { d: ActivityOverview; range: Range }) {
    const [chart, setChart] = useState<"people" | "trend">("people")
    const [open, setOpen] = useState<string | null>(null)
    const [who, setWho] = useState<string>("all")
    const [more, setMore] = useState(false)
    const all = who === "all" ? d.feed : d.feed.filter((e) => e.personId === who)
    const feed = more ? all : all.slice(0, 12)

    return (
        <div className="space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
                <p className="text-muted-foreground max-w-2xl text-sm">Who uses Goldilocks, when, where and what they do. The range is in the page header. Click a person for their own page.</p>
                <p className="text-muted-foreground flex items-center gap-1.5 text-xs">
                    <ShieldCheck className="size-3.5" aria-hidden /> Admins only · pages and actions, never what was typed
                </p>
            </div>
            <KpiRow kpis={d.kpis} />

            <ChartCard
                title={chart === "people" ? "Time in the app, per person" : "People, sessions and assistant questions"}
                description={chart === "people" ? "Active minutes per day (tab open and in use); top five people, the rest as Others" : "Per day in the range"}
                action={<FlipButton<"people" | "trend"> options={[{ value: "people", label: "Per person" }, { value: "trend", label: "Totals" }]} value={chart} onChange={setChart} />}
            >
                {d.people.every((p) => p.daysActive === 0) ? (
                    <Empty>No activity recorded in this range yet. Tracking starts when people next open the app.</Empty>
                ) : chart === "people" ? (
                    <Columns data={d.minutesByPerson} xKey="day" xFormat={dayLabel} stacked series={d.personKeys.map((k, i) => ({ key: k.key, label: k.label, color: SERIES[i] }))} format={hm} height={260} />
                ) : (
                    <TimeLine
                        data={d.byDay}
                        xKey="day"
                        series={[
                            { key: "people", label: "People active", color: "var(--chart-1)" },
                            { key: "sessions", label: "Sessions", color: "var(--chart-2)" },
                            { key: "ai", label: "Assistant questions", color: "var(--chart-3)" },
                        ]}
                        format={fmt.count}
                        height={260}
                    />
                )}
            </ChartCard>

            <ChartCard title="People" description="Sorted by time in the app. Green dot = active in the last 15 minutes.">
                <PeopleTable people={d.people} onOpen={setOpen} />
            </ChartCard>

            <div className="grid gap-4 xl:grid-cols-2">
                <ChartCard title="When" description="Activity by weekday and hour (Dublin time); darker = busier">
                    <WeekHourHeatmap cells={d.hours} unit="page views and actions" />
                </ChartCard>
                <ChartCard title="Where" description="Page views by area">
                    {d.areas.length === 0 ? <Empty>No page views yet.</Empty> : <RankedBars data={d.areas} format={fmt.count} />}
                </ChartCard>
            </div>

            <div className="grid gap-4 xl:grid-cols-3">
                <ChartCard title="What they do" description="Actions by kind">
                    {d.actions.length === 0 ? <Empty>No actions yet.</Empty> : <Donut data={d.actions} center={fmt.count(d.actions.reduce((a, x) => a + x.value, 0))} sub="actions" format={fmt.count} size={220} />}
                </ChartCard>
                <ChartCard title="Assistant questions, per person" className="xl:col-span-2" description="From the assistant's own log; open the Assistant page for answers and cost">
                    {d.people.some((p) => p.aiQuestions > 0) ? (
                        <RankedBars data={d.people.filter((p) => p.aiQuestions > 0).map((p) => ({ label: p.name, value: p.aiQuestions }))} format={fmt.count} />
                    ) : (
                        <Empty>No assistant questions in this range.</Empty>
                    )}
                </ChartCard>
            </div>

            <ChartCard
                title="Recent activity"
                description="Newest first"
                action={
                    <select aria-label="Person" value={who} onChange={(e) => setWho(e.target.value)} className="bg-background h-9 rounded-md border px-2 text-base sm:text-sm">
                        <option value="all">Everyone</option>
                        {d.people.map((p) => (
                            <option key={p.id} value={p.id}>
                                {p.name}
                            </option>
                        ))}
                    </select>
                }
            >
                <FeedTable events={feed} onOpen={setOpen} />
                {all.length > feed.length && (
                    <Button variant="outline" size="sm" className="w-full" onClick={() => setMore(true)}>
                        Show {all.length - feed.length} more
                    </Button>
                )}
            </ChartCard>

            <PersonSheet id={open} range={range} onClose={() => setOpen(null)} />
        </div>
    )
}

function Spark({ values }: { values: number[] }) {
    const max = Math.max(1, ...values)
    return (
        <svg viewBox={`0 0 ${values.length * 5} 20`} className="h-5 w-[70px]" aria-hidden>
            {values.map((v, i) => (
                <rect key={i} x={i * 5} y={20 - (v / max) * 20} width={3.5} height={Math.max(v ? 1.5 : 0.5, (v / max) * 20)} rx={0.8} fill={v ? "var(--chart-1)" : "var(--border)"} />
            ))}
        </svg>
    )
}

function PeopleTable({ people, onOpen }: { people: UsagePerson[]; onOpen: (id: string) => void }) {
    return (
        <div className="-mx-4 overflow-x-auto">
            <Table className="min-w-[760px]">
                <TableHeader>
                    <TableRow>
                        <TableHead className="pl-4">Person</TableHead>
                        <TableHead>Last seen</TableHead>
                        <TableHead className="text-right">Days active</TableHead>
                        <TableHead className="text-right">Time</TableHead>
                        <TableHead className="text-right">Sessions</TableHead>
                        <TableHead className="text-right">Actions</TableHead>
                        <TableHead className="text-right">Assistant</TableHead>
                        <TableHead>Most used</TableHead>
                        <TableHead className="pr-4">Last 14 days</TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {people.map((p) => (
                        <TableRow key={p.id} className="cursor-pointer" onClick={() => onOpen(p.id)}>
                            <TableCell className="pl-4">
                                <button type="button" className="flex min-h-11 items-center gap-2 text-left" onClick={() => onOpen(p.id)}>
                                    <span className={cn("size-2 shrink-0 rounded-full", online(p) ? "bg-emerald-500" : "bg-border")} aria-label={online(p) ? "Active now" : undefined} />
                                    <span>
                                        <span className="block font-medium">{p.name}</span>
                                        <span className="text-muted-foreground block text-xs">
                                            {roleLabel(p.role)} · {p.branch ?? "All branches"}
                                        </span>
                                    </span>
                                </button>
                            </TableCell>
                            <TableCell className="text-muted-foreground whitespace-nowrap">{ago(p.lastSeen)}</TableCell>
                            <TableCell className="text-right tabular-nums">{p.daysActive}</TableCell>
                            <TableCell className="text-right whitespace-nowrap tabular-nums">{hm(p.activeMinutes)}</TableCell>
                            <TableCell className="text-right tabular-nums">{fmt.count(p.sessions)}</TableCell>
                            <TableCell className="text-right tabular-nums">{fmt.count(p.actions)}</TableCell>
                            <TableCell className="text-right tabular-nums">{fmt.count(p.aiQuestions)}</TableCell>
                            <TableCell>
                                {p.topArea ? <Badge variant="secondary">{p.topArea}</Badge> : <span className="text-muted-foreground">–</span>}
                            </TableCell>
                            <TableCell className="pr-4">
                                <Spark values={p.trend} />
                            </TableCell>
                        </TableRow>
                    ))}
                </TableBody>
            </Table>
        </div>
    )
}

function FeedTable({ events, onOpen, hidePerson }: { events: UsageEvent[]; onOpen?: (id: string) => void; hidePerson?: boolean }) {
    if (events.length === 0) return <Empty>Nothing in this range.</Empty>
    return (
        <div className="-mx-4 overflow-x-auto">
            <Table className={hidePerson ? "min-w-[480px]" : "min-w-[640px]"}>
                <TableHeader>
                    <TableRow>
                        <TableHead className="pl-4">When</TableHead>
                        {!hidePerson && <TableHead>Who</TableHead>}
                        <TableHead>Action</TableHead>
                        <TableHead className="pr-4">Detail</TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {events.map((e, i) => (
                        <TableRow key={`${e.at}:${e.personId}:${i}`}>
                            <TableCell className="text-muted-foreground pl-4 whitespace-nowrap tabular-nums">{when(e.at)}</TableCell>
                            {!hidePerson && (
                                <TableCell>
                                    <button type="button" className="min-h-11 font-medium hover:underline" onClick={() => onOpen?.(e.personId)}>
                                        {e.name}
                                    </button>
                                </TableCell>
                            )}
                            <TableCell className="whitespace-nowrap">
                                {e.action} <span className="text-muted-foreground text-xs">· {e.area}</span>
                            </TableCell>
                            <TableCell className="text-muted-foreground pr-4">{e.detail ?? ""}</TableCell>
                        </TableRow>
                    ))}
                </TableBody>
            </Table>
        </div>
    )
}

function PersonSheet({ id, range, onClose }: { id: string | null; range: Range; onClose: () => void }) {
    const q = useActivityPerson(id, range.preset)
    const d = q.data
    const [view, setView] = useState<"year" | "hours">("year")
    return (
        <Sheet open={!!id} onOpenChange={(o) => !o && onClose()}>
            <SheetContent className="w-full overflow-y-auto sm:max-w-2xl">
                {q.isPending && (
                    <div className="p-4">
                        <SheetTitle className="sr-only">Loading</SheetTitle>
                        <TabSkeleton />
                    </div>
                )}
                {q.isError && (
                    <div className="p-4">
                        <SheetTitle className="sr-only">Couldn&apos;t load</SheetTitle>
                        <TabError onRetry={() => void q.refetch()} />
                    </div>
                )}
                {d && (
                    <>
                        <SheetHeader>
                            <SheetTitle className="flex items-center gap-2">
                                <span className={cn("size-2.5 rounded-full", online(d.person) ? "bg-emerald-500" : "bg-border")} aria-hidden />
                                {d.person.name}
                            </SheetTitle>
                            <SheetDescription>
                                {roleLabel(d.person.role)} · {d.person.branch ?? "All branches"} · last seen {ago(d.person.lastSeen)}
                            </SheetDescription>
                        </SheetHeader>
                        <div className="space-y-4 px-4 pb-6">
                            <KpiRow kpis={d.kpis} />
                            <ChartCard
                                title={view === "year" ? "Days in the app" : "When"}
                                description={view === "year" ? "Active minutes per day, last 12 months" : "By weekday and hour in the range (Dublin time)"}
                                action={<FlipButton<"year" | "hours"> options={[{ value: "year", label: "Per day" }, { value: "hours", label: "Weekday × hour" }]} value={view} onChange={setView} />}
                            >
                                {view === "year" ? <CalendarHeatmap days={d.year} from={d.year[0].day} to={d.year[d.year.length - 1].day} format={(n) => (n ? hm(n) : "not in")} /> : <WeekHourHeatmap cells={d.hours} unit="page views and actions" />}
                            </ChartCard>
                            <div className="grid gap-4 sm:grid-cols-2">
                                <ChartCard title="Where" description="Page views by area">
                                    {d.areas.length ? <RankedBars data={d.areas} format={fmt.count} /> : <Empty>No page views in this range.</Empty>}
                                </ChartCard>
                                <ChartCard title="What" description="Actions by kind">
                                    {d.actions.length ? <RankedBars data={d.actions} format={fmt.count} /> : <Empty>No actions in this range.</Empty>}
                                </ChartCard>
                            </div>
                            <ChartCard title="Recent activity">
                                <FeedTable events={d.feed} hidePerson />
                            </ChartCard>
                        </div>
                    </>
                )}
            </SheetContent>
        </Sheet>
    )
}
