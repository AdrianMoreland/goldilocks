import { useState } from "react"
import { ChartCard, Empty, KpiRow, TabSkeleton } from "@/app/analytics/components/kit"
import { CalendarHeatmap, RankedBars, WeekHourHeatmap } from "@/app/analytics/components/charts"
import { type Range } from "@/app/analytics/components/range"
import { FlipButton } from "@/app/analytics/components/flip"
import { dayLabel, fmt, titleCase } from "@/app/analytics/format"
import { useAnalyticsTab } from "@/app/analytics/tabs/use-tab"
import { TabError } from "@/app/analytics/tabs/tab-error"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { DEFAULT_HELD_CUTOFF } from "@goldilocks/shared-types"
import { useHeldCutoff } from "@/api/analytics.api"

const KIND: Record<string, string> = { TRADESHEET: "Tradesheet", WORKBOOK: "Workbook", BC_HISTORY: "BC history" }
const kindLabel = (k: string) => KIND[k] ?? titleCase(k)
const dateTime = new Intl.DateTimeFormat("en-IE", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Dublin" })

/** Admin · Ops: is the price feed healthy, are the imports running, and the settings the analytics depend on. */
export function OpsTab({ range }: { range: Range }) {
    const [mode, setMode] = useState<"hours" | "days">("hours")
    const q = useAnalyticsTab("ops", range.preset)
    // The per-day calendar always covers the last 12 months.
    const year = useAnalyticsTab("ops", "12m")
    return (
        <div className="space-y-4">
            <p className="text-muted-foreground max-w-xl text-sm">The price feed, the imports, and the settings Analytics depends on. The range is in the page header.</p>
            {q.isPending ? (
                <TabSkeleton />
            ) : q.isError ? (
                <TabError onRetry={() => void q.refetch()} />
            ) : (
                <>
                    <KpiRow kpis={q.data.kpis} />
                    <ChartCard
                        title="Failed price-feed fetches"
                        description={mode === "hours" ? "By weekday and hour (Dublin time) in the range; darker = more failures" : "Per day, last 12 months (fetches are recorded from 22 Sept 2026)"}
                        notes={q.data.notes}
                        chart="feedFailures"
                        action={
                            <FlipButton<"hours" | "days"> options={[{ value: "hours", label: "Weekday × hour" }, { value: "days", label: "Per day" }]} value={mode} onChange={setMode} />
                        }
                    >
                        {mode === "hours" ? (
                            <WeekHourHeatmap cells={q.data.feedFailures} unit="failed fetches" />
                        ) : year.data ? (
                            <CalendarHeatmap
                                days={year.data.feedByDay.map((d) => ({ day: d.day, value: d.failed }))}
                                from={year.data.period.current.from}
                                to={year.data.period.current.to}
                                format={(n) => `${fmt.count(n)} failed`}
                            />
                        ) : (
                            <TabSkeleton />
                        )}
                    </ChartCard>
                    <div className="grid gap-4 xl:grid-cols-2">
                        <ChartCard title="Imports by kind" description="In the range">
                            {q.data.importsByKind.length === 0 ? <Empty>No imports in this range.</Empty> : <RankedBars data={q.data.importsByKind.map((k) => ({ label: kindLabel(k.label), value: k.value }))} format={fmt.count} />}
                        </ChartCard>
                        <ChartCard title="Recent imports">
                            {q.data.imports.length === 0 ? (
                                <Empty>No imports yet.</Empty>
                            ) : (
                                <ul className="divide-y text-sm">
                                    {q.data.imports.map((i) => (
                                        <li key={`${i.at}:${i.file}`} className="flex items-center justify-between gap-3 py-2">
                                            <span className="min-w-0 truncate">
                                                <b className="font-medium">{kindLabel(i.kind)}</b> · {i.file}
                                            </span>
                                            <span className="text-muted-foreground shrink-0 text-xs">{dateTime.format(new Date(i.at))} · {i.by}</span>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </ChartCard>
                    </div>
                </>
            )}
            <HeldCutoffCard />
        </div>
    )
}

function HeldCutoffCard() {
    const { cutoff, loading, save, saving } = useHeldCutoff()
    // Only what the admin has typed; until then the saved date shows.
    const [typed, setTyped] = useState<string | null>(null)
    const saved = cutoff?.date
    const value = typed ?? saved ?? ""
    const valid = /^\d{4}-\d{2}-\d{2}$/.test(value)
    return (
        <ChartCard title="Goods held: count from" description="Analytics · Stock & orders ages paid, not-collected trades from this date. Before it, collections were not ticked reliably.">
            {!loading && !saved ? (
                <Empty>Couldn&apos;t load the cut-off date. Try again in a moment.</Empty>
            ) : (
                <form
                    className="flex flex-wrap items-end gap-2"
                    onSubmit={(e) => {
                        e.preventDefault()
                        if (valid) save({ date: value }, { onSuccess: () => setTyped(null) })
                    }}
                >
                    <label className="space-y-1 text-xs">
                        <span className="text-muted-foreground">Cut-off date</span>
                        <Input id="held-cutoff" type="date" value={value} disabled={loading} onChange={(e) => setTyped(e.target.value)} className="w-44" />
                    </label>
                    <Button type="submit" size="sm" className="cursor-pointer" disabled={loading || saving || !valid || value === saved}>
                        {saving ? "Saving…" : "Save"}
                    </Button>
                    {saved && saved !== DEFAULT_HELD_CUTOFF && (
                        <Button type="button" size="sm" variant="ghost" className="cursor-pointer" disabled={saving} onClick={() => save({ date: DEFAULT_HELD_CUTOFF }, { onSuccess: () => setTyped(null) })}>
                            Reset to {dayLabel(DEFAULT_HELD_CUTOFF)}
                        </Button>
                    )}
                </form>
            )}
        </ChartCard>
    )
}
