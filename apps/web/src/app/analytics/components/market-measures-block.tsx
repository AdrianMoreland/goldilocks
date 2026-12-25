import { useMemo, useState, type ReactNode } from "react"
import type { AnalyticsMetal, PricingAnalytics } from "@goldilocks/shared-types"
import { useSpotHistory } from "@/api/analytics.api"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { ChartCard, Empty, TabSkeleton } from "./kit"
import { TimeLine } from "./charts"
import { METAL_COLOR } from "./colors"
import { fmt, titleCase } from "../format"
import { thinForChart, type SpotRow } from "../market-metrics"
import {
    biggestFall, changeSince, closeDates, correlation, correlationWords, drawdownSeries, highSince, monthsBefore, movingAverage, PERIODS, recordedCloses, rsi, rsiWords,
    seasonality, tenDayVolatility, yearHigh, type Close,
} from "../market-measures"

const METALS: AnalyticsMetal[] = ["GOLD", "SILVER", "PLATINUM", "PALLADIUM"]
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
const dateFormat = new Intl.DateTimeFormat("en-IE", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })
const dateLabel = (iso: string) => dateFormat.format(new Date(`${iso}T00:00:00Z`))
const monthFormat = new Intl.DateTimeFormat("en-IE", { month: "short", year: "numeric", timeZone: "UTC" })
const monthYear = (iso: string) => monthFormat.format(new Date(`${iso}T00:00:00Z`))
const signedPct = (n: number) => `${n > 0 ? "+" : ""}${n.toFixed(1)}%`
const belowText = (below: number) => (below < 0.05 ? "At the high" : `${below.toFixed(1)}% below`)

type Series = { metal: AnalyticsMetal; closes: Close[] }

/** Market measures, each worked out in the browser from every stored daily close, whatever the page's range. */
export function MarketMeasures() {
    const history = useSpotHistory(true)
    const series = useMemo(() => METALS.map((metal) => ({ metal, closes: recordedCloses(history.data?.spot ?? [], metal) })).filter((s) => s.closes.length > 0), [history.data])
    if (history.isError) return <Empty>The full price history couldn&apos;t be loaded.</Empty>
    if (!history.data) return <TabSkeleton />
    if (series.length === 0) return <Empty>No price history yet.</Empty>
    const { latest, behind } = closeDates(series)
    return (
        <div className="space-y-4">
            <p className="text-muted-foreground text-xs">
                In euro per ounce, from the stored daily closes up to {dateLabel(latest)}.
                {behind.map((s) => ` ${titleCase(s.metal)}'s closes end earlier, on ${dateLabel(s.last)}, and its figures run to that date.`).join("")} These describe past prices only and don&apos;t change with the date range above.
            </p>
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                <ChangesCard series={series} />
                <HighsCard series={series} />
                <AveragesCard series={series} />
                <RecentCard series={series} spot={history.data.spot} />
                <DrawdownCard series={series} />
                <SeasonCard series={series} />
                <CorrelationCard series={series} spot={history.data.spot} />
            </div>
        </div>
    )
}

/** A table with one column per metal that has history. */
function MetalTable({ series, label, rows }: { series: Series[]; label: string; rows: { label: string; cell: (s: Series) => ReactNode }[] }) {
    return (
        <Table className="text-xs">
            <TableHeader>
                <TableRow>
                    <TableHead className="h-8 px-1">{label}</TableHead>
                    {series.map((s) => (
                        <TableHead key={s.metal} className="h-8 px-1 text-right">
                            <span className="mr-1 hidden size-2 rounded-full sm:inline-block" style={{ background: METAL_COLOR[s.metal] }} aria-hidden />
                            {titleCase(s.metal)}
                        </TableHead>
                    ))}
                </TableRow>
            </TableHeader>
            <TableBody>
                {rows.map((r) => (
                    <TableRow key={r.label}>
                        <TableCell className="text-muted-foreground px-1 align-top whitespace-normal">{r.label}</TableCell>
                        {series.map((s) => (
                            <TableCell key={s.metal} className="px-1 text-right align-top whitespace-normal tabular-nums">
                                {r.cell(s)}
                            </TableCell>
                        ))}
                    </TableRow>
                ))}
            </TableBody>
        </Table>
    )
}

const Sub = ({ children }: { children: ReactNode }) => <div className="text-muted-foreground text-[11px]">{children}</div>

function ChangesCard({ series }: { series: Series[] }) {
    return (
        <ChartCard title="Change by period" description="How much each price has moved up to the latest close. A dash means the history doesn't reach back that far.">
            <MetalTable
                series={series}
                label="Over"
                rows={PERIODS.map((p) => ({
                    label: p.label,
                    cell: ({ closes }) => {
                        const change = changeSince(closes, p.start(closes.at(-1)!.day))
                        return change === null ? "–" : signedPct(change)
                    },
                }))}
            />
        </ChartCard>
    )
}

function HighsCard({ series }: { series: Series[] }) {
    const cell = (high: ReturnType<typeof highSince>) =>
        high ? (
            <>
                {belowText(high.below)}
                <Sub>{fmt.eur(high.close)}</Sub>
                <Sub>{monthYear(high.day)}</Sub>
            </>
        ) : (
            "–"
        )
    return (
        <ChartCard title="Distance from highs" description="Where the latest close stands against the highest close of the past year and of all the stored history.">
            <MetalTable
                series={series}
                label="High"
                rows={[
                    { label: "52 weeks", cell: ({ closes }) => cell(yearHigh(closes)) },
                    { label: "Stored", cell: ({ closes }) => cell(highSince(closes)) },
                    { label: "History from", cell: ({ closes }) => monthYear(closes[0].day) },
                ]}
            />
        </ChartCard>
    )
}

function AveragesCard({ series }: { series: Series[] }) {
    return (
        <ChartCard title="Moving averages" description="The latest close against the average of the last 50, 100 and 200 daily closes.">
            <MetalTable
                series={series}
                label="Average"
                rows={[50, 100, 200].map((n) => ({
                    label: `${n}\u2011day`,
                    cell: ({ closes }) => {
                        const ma = movingAverage(closes, n)
                        return ma ? (
                            <>
                                {Math.abs(ma.diff) < 0.05 ? "Level" : `${Math.abs(ma.diff).toFixed(1)}% ${ma.diff > 0 ? "above" : "below"}`}
                                <Sub>{fmt.eur(ma.average)}</Sub>
                            </>
                        ) : (
                            "–"
                        )
                    },
                }))}
            />
        </ChartCard>
    )
}

function RecentCard({ series, spot }: { series: Series[]; spot: PricingAnalytics["spot"] }) {
    const rows = useMemo(() => series.map((s) => ({ ...s, rsi: rsi(s.closes), vol: tenDayVolatility(spot, s.metal) })), [series, spot])
    return (
        <ChartCard title="Recent moves" description="RSI compares the size of recent rises and falls over 14 days, from 0 (all falls) to 100 (all rises). 10-day volatility is how much the price has been swinging, scaled to a year.">
            <ul className="divide-y text-xs" role="list">
                {rows.map((r) => (
                    <li key={r.metal} className="space-y-0.5 py-2 first:pt-0 last:pb-0">
                        <div className="flex items-center gap-1.5 font-medium">
                            <span className="inline-block size-2 rounded-full" style={{ background: METAL_COLOR[r.metal] }} aria-hidden />
                            {titleCase(r.metal)}
                        </div>
                        <div>{r.rsi === null ? "RSI: not enough closes yet." : `${rsiWords(r.rsi)} (RSI ${Math.round(r.rsi)}).`}</div>
                        <div className="text-muted-foreground">
                            {r.vol === null ? "10-day volatility: not enough recent closes." : `10-day volatility ${r.vol.now.toFixed(0)}%; the middle reading in the stored history is ${r.vol.typical.toFixed(0)}%.`}
                        </div>
                    </li>
                ))}
            </ul>
        </ChartCard>
    )
}

function MetalToggle({ series, value, onChange, label }: { series: Series[]; value: AnalyticsMetal; onChange: (m: AnalyticsMetal) => void; label: string }) {
    return (
        <ToggleGroup type="single" variant="outline" size="sm" value={value} onValueChange={(v) => v && onChange(v as AnalyticsMetal)} aria-label={label}>
            {series.map((s) => (
                <ToggleGroupItem key={s.metal} value={s.metal} className="flex-none px-2.5 text-xs">
                    {titleCase(s.metal)}
                </ToggleGroupItem>
            ))}
        </ToggleGroup>
    )
}

/** The chosen metal, falling back to the first that has history. */
function useMetal(series: Series[]) {
    const [metal, setMetal] = useState<AnalyticsMetal>("GOLD")
    return { current: series.find((s) => s.metal === metal) ?? series[0], setMetal }
}

function DrawdownCard({ series }: { series: Series[] }) {
    const { current, setMetal } = useMetal(series)
    const { closes, metal } = current
    const rows = useMemo(() => thinForChart(drawdownSeries(closes)), [closes])
    const falls = [
        { label: "Past year", fall: biggestFall(closes, monthsBefore(closes.at(-1)!.day, 12)) },
        { label: `Since ${monthYear(closes[0].day)}`, fall: biggestFall(closes) },
    ]
    return (
        <ChartCard
            className="lg:col-span-2"
            title="Drawdown"
            description="How far the price stood below its highest stored close up to each day. 0% is a new high."
            action={<MetalToggle series={series} value={metal} onChange={setMetal} label="Drawdown metal" />}
        >
            <dl className="space-y-1 text-xs">
                {falls.map(({ label, fall }) => (
                    <div key={label} className="flex flex-wrap gap-x-1.5">
                        <dt className="text-muted-foreground">Biggest fall, {label.charAt(0).toLowerCase() + label.slice(1)}:</dt>
                        <dd className="tabular-nums">
                            {fall ? `${fall.percent.toFixed(1)}%, from ${dateLabel(fall.peak.day)} to ${dateLabel(fall.trough.day)}` : "none"}
                        </dd>
                    </div>
                ))}
            </dl>
            <TimeLine curve="linear" data={rows} xKey="day" xFormat={monthYear} series={[{ key: "value", label: "Below the high", color: METAL_COLOR[metal] }]} format={(n) => `${n.toFixed(0)}%`} />
        </ChartCard>
    )
}

function SeasonCard({ series }: { series: Series[] }) {
    const { current, setMetal } = useMetal(series)
    const months = useMemo(() => seasonality(current.closes), [current.closes])
    const max = Math.max(0, ...months.map((m) => Math.abs(m.average ?? 0)))
    return (
        <ChartCard
            title="Seasonality"
            description="The average change in each calendar month over the stored years, and in how many of them the price rose. Past months say nothing about the next one."
            action={<MetalToggle series={series} value={current.metal} onChange={setMetal} label="Seasonality metal" />}
        >
            {months.every((m) => m.years === 0) ? (
                <Empty>Not enough full months yet.</Empty>
            ) : (
                <ul className="space-y-1 text-xs" role="list">
                    {months.map((m) => (
                        <li key={m.month} className="grid grid-cols-[2rem_minmax(0,1fr)_3.5rem_5.5rem] items-center gap-2 tabular-nums">
                            <span className="text-muted-foreground">{MONTHS[m.month]}</span>
                            {/* Falls grow left of the middle line, rises right of it. */}
                            <span className="relative h-3" aria-hidden>
                                <span className="bg-border absolute inset-y-0 left-1/2 w-px" />
                                {m.average !== null && max > 0 && (
                                    <span
                                        className="absolute inset-y-0"
                                        style={{ background: METAL_COLOR[current.metal], width: `${(Math.abs(m.average) / max) * 50}%`, ...(m.average < 0 ? { right: "50%" } : { left: "50%" }) }}
                                    />
                                )}
                            </span>
                            <span className="text-right">{m.average === null ? "–" : signedPct(m.average)}</span>
                            <span className="text-muted-foreground text-right">{m.years === 0 ? "" : `rose ${m.rose} of ${m.years}`}</span>
                        </li>
                    ))}
                </ul>
            )}
        </ChartCard>
    )
}

function CorrelationCard({ series, spot }: { series: Series[]; spot: SpotRow[] }) {
    const pairs = useMemo(
        () => series.flatMap((a, i) => series.slice(i + 1).map((b) => ({ a: a.metal, b: b.metal, r: correlation(spot, a.metal, b.metal) }))),
        [series, spot],
    )
    return (
        <ChartCard title="Correlation" description="How closely two metals' daily moves have gone together over the past year. 1 is in step, 0 is no link, -1 is opposite.">
            {pairs.length === 0 ? (
                <Empty>Two metals are needed to compare.</Empty>
            ) : (
                <ul className="divide-y text-xs" role="list">
                    {pairs.map((p) => (
                        <li key={`${p.a}-${p.b}`} className="flex flex-wrap items-baseline justify-between gap-x-3 py-1.5">
                            <span>
                                {titleCase(p.a)} and {titleCase(p.b).toLowerCase()}
                            </span>
                            <span className="text-muted-foreground">
                                {p.r === null ? "not enough shared days" : correlationWords(p.r)}
                                {p.r !== null && <span className="text-foreground ml-2 font-semibold tabular-nums">{p.r.toFixed(2)}</span>}
                            </span>
                        </li>
                    ))}
                </ul>
            )}
        </ChartCard>
    )
}
