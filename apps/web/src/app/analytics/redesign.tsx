import { useMemo, useState } from "react"
import { Link } from "react-router-dom"
import type { AnalyticsMetal, MoneyAnalytics, MoneyFigures, PermissionKey } from "@goldilocks/shared-types"
import { useMyPermissions } from "@/api/permissions.api"
import { BaseLayout } from "@/components/layouts/base-layout"
import { CountTabs } from "@/components/ui/count-tabs"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { useMarketData } from "@/hooks/use-market-data.hook"
import { cn } from "@/lib/utils"
import { useHeldCutoff } from "@/api/analytics.api"
import type { MetalType } from "@/lib/types"
import { SpotChart } from "./components/spot-chart"
import { ChartCard, Empty, KpiRow, TabSkeleton } from "./components/kit"
import { CalendarHeatmap, Columns, Donut, RankedBars, TimeLine, TreeMap } from "./components/charts"
import { ColorBars, ColorColumns, DivergingBars, MoveCalendar, Sankey, type SankeyLink, type SankeyNode } from "./components/redesign-charts"
import { RangeSelect, type Range } from "./components/range"
import { FlipButton } from "./components/flip"
import { METAL_COLOR, SINGLE } from "./components/colors"
import { dayLabel, fmt, monthLabel, PRESET_LABEL, STEP_LABEL, titleCase } from "./format"
import { useAnalyticsTab } from "./tabs/use-tab"
import { TabError } from "./tabs/tab-error"

type TabId = "market" | "trade" | "stock"
/** Three tabs, each shown only to people who hold its permission (the API enforces the same). */
const TABS: { id: TabId; label: string; permission: PermissionKey }[] = [
    { id: "market", label: "Market", permission: "analytics.market" },
    { id: "trade", label: "Trade", permission: "analytics.trade" },
    { id: "stock", label: "Stock", permission: "analytics.stock" },
]
const TAB_KEY = "analytics-tab"
const read = () => {
    try {
        const saved = localStorage.getItem(TAB_KEY)
        return TABS.some((t) => t.id === saved) ? (saved as TabId) : null
    } catch {
        return null
    }
}

export function AnalyticsRedesign() {
    const permissions = useMyPermissions()
    const [chosen, setChosen] = useState<TabId | null>(read)
    const [range, setRange] = useState<Range>({ preset: "90d" })
    const visible = TABS.filter((t) => permissions.can(t.permission))
    const active = visible.find((t) => t.id === chosen) ?? visible[0]
    const choose = (id: string) => {
        setChosen(id as TabId)
        try {
            localStorage.setItem(TAB_KEY, id)
        } catch {
            /* not remembered */
        }
    }
    return (
        <BaseLayout title="Analytics" description="Market, trade and stock" headerActions={() => <RangeSelect value={range} onChange={setRange} />}>
            <div className="space-y-4 px-4 lg:px-6">
                {permissions.isPending ? (
                    <TabSkeleton />
                ) : !active ? (
                    <Empty>You don&apos;t have access to any Analytics tab. Ask an admin if you need one.</Empty>
                ) : (
                    <>
                        {/* The tabs stay under the page header while the charts scroll. */}
                        <div className="bg-background sticky z-30 -mx-4 -mt-4 border-b px-4 pt-3 lg:-mx-6 lg:px-6 md:-mt-6" style={{ top: "var(--header-height)" }}>
                            <CountTabs aria-label="Analytics sections" value={active.id} onValueChange={choose} items={visible.map((t) => ({ value: t.id, label: t.label }))} />
                        </div>
                        {range.custom && (
                            <p className="text-muted-foreground text-xs">
                                Custom {range.custom.from} to {range.custom.to}: this page shows {PRESET_LABEL[range.preset].toLowerCase()}, the smallest standard range that covers it.
                            </p>
                        )}
                        {active.id === "market" && <Market range={range} />}
                        {active.id === "trade" && <Trade range={range} />}
                        {active.id === "stock" && <Stock range={range} />}
                    </>
                )}
            </div>
        </BaseLayout>
    )
}

// ── Market ─────────────────────────────────────────────────────────────────────────────────────────────────────────

const METALS: AnalyticsMetal[] = ["GOLD", "SILVER", "PLATINUM", "PALLADIUM"]

function MetalPicker({ value, onChange }: { value: AnalyticsMetal; onChange: (m: AnalyticsMetal) => void }) {
    return (
        <Select value={value} onValueChange={(v) => onChange(v as AnalyticsMetal)}>
            <SelectTrigger size="sm" className="h-8 w-32 text-xs" aria-label="Metal">
                <span className="inline-block size-2 rounded-full" style={{ background: METAL_COLOR[value] }} aria-hidden />
                <SelectValue />
            </SelectTrigger>
            <SelectContent>
                {METALS.map((m) => (
                    <SelectItem key={m} value={m}>{titleCase(m)}</SelectItem>
                ))}
            </SelectContent>
        </Select>
    )
}

function Market({ range }: { range: Range }) {
    const q = useAnalyticsTab("pricing", range.preset)
    const charged = useAnalyticsTab("stockExtra", range.preset)
    const market = useMarketData({ quiet: true })
    const [metal, setMetal] = useState<AnalyticsMetal>("GOLD")
    const spot = market.spotPrices.find((p) => p.metalType === metal)
    const [moveRange, setMoveRange] = useState<Range>({ preset: "12m" })
    const [moveUnit, setMoveUnit] = useState<"pct" | "eur">("pct")
    const today = new Date().toISOString().slice(0, 10)
    const moveFrom = moveRange.preset === "month" ? `${today.slice(0, 7)}-01` : moveRange.preset === "ytd" ? `${today.slice(0, 4)}-01-01` : (() => {
        const d = new Date(`${today}T00:00:00Z`)
        d.setUTCFullYear(d.getUTCFullYear() - 1)
        d.setUTCDate(d.getUTCDate() + 1)
        return d.toISOString().slice(0, 10)
    })()
    const moves = useMemo(() => {
        const closes = market.historicSpot
            .filter((h) => h.metalType === metal && h.priceEur > 0)
            .map((h) => ({ day: h.timestamp.slice(0, 10), close: h.priceEur }))
            .sort((a, b) => a.day.localeCompare(b.day))
        const out: { day: string; pct: number; eur: number; close: number }[] = []
        for (let i = 1; i < closes.length; i++) {
            if (closes[i].day < moveFrom) continue
            const prev = closes[i - 1].close
            out.push({ day: closes[i].day, close: closes[i].close, eur: closes[i].close - prev, pct: closes[i].close / prev - 1 })
        }
        return out
    }, [market.historicSpot, metal, moveFrom])
    // Today's move from the live spot against the previous close, until today has a close of its own.
    const live = spot && spot.previousClose ? { day: today, close: spot.priceEur, eur: spot.priceEur - spot.previousClose, pct: spot.priceEur / spot.previousClose - 1 } : null
    if (q.isPending) return <TabSkeleton />
    if (q.isError) return <TabError onRetry={() => void q.refetch()} />
    const d = q.data
    const premiumRows = [...new Set(d.premiumHistory.map((p) => p.day))].map((day) => ({
        day,
        ...Object.fromEntries(d.premiumHistory.filter((p) => p.day === day).map((p) => [p.metal, p.premium * 100])),
    }))
    return (
        <div className="space-y-4">
            <KpiRow kpis={d.kpis} />
            <ChartCard
                title="Daily spot move"
                description={`${titleCase(metal)}: each day's close against the day before`}
                action={
                    <div className="flex flex-wrap items-center justify-end gap-2">
                        <MetalPicker value={metal} onChange={setMetal} />
                        <FlipButton<"pct" | "eur"> options={[{ value: "pct", label: "%" }, { value: "eur", label: "€/oz" }]} value={moveUnit} onChange={setMoveUnit} />
                        <RangeSelect value={moveRange} onChange={setMoveRange} options={["month", "ytd", "12m"]} custom={false} label="Calendar range" />
                    </div>
                }
            >
                {moves.length === 0 ? (
                    market.loading ? <TabSkeleton /> : <Empty>{market.error ? "The price history couldn't be loaded." : "No closes in this range."}</Empty>
                ) : <MoveCalendar moves={moves} from={moveFrom} to={today} unit={moveUnit} live={live} />}
            </ChartCard>
            <div className="h-[340px]">
                {market.historicSpot.length > 0 ? (
                    <SpotChart data={market.historicSpot} selectedMetal={metal as MetalType} />
                ) : market.loading ? (
                    <TabSkeleton />
                ) : (
                    <Empty>{market.error ? "The price history couldn't be loaded." : "No price history yet."}</Empty>
                )}
            </div>
            <ChartCard
                title="Average price premium over time"
                description={premiumRows.length > 0 ? "Average Price premium per metal, from the daily price snapshot" : "Premium charged on invoiced gold sales, weekly median · (receipt − VAT) ÷ (pieces × spot × fine oz) − 1"}
            >
                {premiumRows.length === 0 ? (
                    charged.isError ? (
                        <Empty>The premium charged couldn&apos;t be loaded.</Empty>
                    ) : !charged.data ? (
                        <TabSkeleton />
                    ) : charged.data.premiumCharged.length === 0 ? (
                        <Empty>No invoiced gold sales in this range.</Empty>
                    ) : (
                        <>
                            <TimeLine
                                data={charged.data.premiumCharged.map((w) => ({ day: w.week, GOLD: w.median * 100 }))}
                                xKey="day"
                                series={[{ key: "GOLD", label: "Gold", color: METAL_COLOR.GOLD }]}
                                format={(n) => `${n.toFixed(1)}%`}
                            />
                            <p className="text-muted-foreground text-xs">
                                The daily price snapshot that should feed this chart has not recorded any days, so this shows the premium actually charged on the tradesheet instead (weeks with 3+ sales). Silver is left out: its VAT sits on the sheet in a way that makes the figure unreliable.
                            </p>
                        </>
                    )
                ) : (
                    <TimeLine data={premiumRows} xKey="day" series={METALS.map((m) => ({ key: m, label: titleCase(m), color: METAL_COLOR[m] }))} format={(n) => `${n.toFixed(1)}%`} />
                )}
            </ChartCard>
            <ChartCard title="Market modes" description="Company-wide switches, set in Admin">
                <div className="flex flex-wrap items-center gap-2 text-sm">
                    {(["weekend", "volatile", "shortage"] as const).map((m) => (
                        <Badge key={m} variant={d.marketMode[m] ? "default" : "outline"}>
                            {titleCase(m)}: {d.marketMode[m] ? "on" : "off"}
                        </Badge>
                    ))}
                    {d.marketMode.updatedAt && (
                        <span className="text-muted-foreground text-xs">
                            Last changed {dayLabel(d.marketMode.updatedAt.slice(0, 10))}
                            {d.marketMode.updatedBy ? ` by ${d.marketMode.updatedBy}` : ""}
                        </span>
                    )}
                </div>
            </ChartCard>
        </div>
    )
}

// ── Money ──────────────────────────────────────────────────────────────────────────────────────────────────────────

type Measure = "profit" | "invoiced" | "receipts" | "costs" | "margin"
const MEASURES: { id: Measure; label: string }[] = [
    { id: "profit", label: "Profit" },
    { id: "invoiced", label: "Invoiced" },
    { id: "receipts", label: "Receipts" },
    { id: "costs", label: "Costs" },
    { id: "margin", label: "Margin %" },
]
const ZERO: MoneyFigures = { profit: 0, invoiced: 0, receipts: 0, costs: 0, vat: 0, hedging: 0, notCosted: 0, marginProfit: 0, marginReceipts: 0 }
const addInto = (a: MoneyFigures, b: MoneyFigures) => {
    for (const k of Object.keys(ZERO) as (keyof MoneyFigures)[]) a[k] += b[k]
    return a
}
const BRANCH: Record<string, string> = { DU: "Dublin", BL: "Blanchardstown", CO: "Cork", BC: "Barcelona", Other: "No branch" }

function SectionTitle({ children }: { children: React.ReactNode }) {
    return <h2 className="text-muted-foreground pt-2 text-xs font-semibold tracking-wide uppercase">{children}</h2>
}

/** Trade: money, trades and orders together, since they are one flow from quote to collection. */
function Trade({ range }: { range: Range }) {
    const q = useAnalyticsTab("money", range.preset)
    const orders = useAnalyticsTab("orders", range.preset)
    const extra = useAnalyticsTab("stockExtra", range.preset)
    const customers = useAnalyticsTab("customers", range.preset)
    if (q.isPending || orders.isPending || extra.isPending) return <TabSkeleton />
    if (q.isError || orders.isError || extra.isError) return <TabError onRetry={() => void Promise.all([q.refetch(), orders.refetch(), extra.refetch()])} />
    const d = q.data
    return (
        <div className="space-y-4">
            <SectionTitle>Money</SectionTitle>
            <KpiRow kpis={d.kpis} />
            <MoneyByMonth d={d} />
            <MoneyFlow d={d} />
            <div className="grid gap-4 xl:grid-cols-2">
                <ProfitCalendar d={d} />
                <QuoteRate d={d} />
            </div>
            <RevenueByProduct d={d} />
            <SectionTitle>Trades and orders</SectionTitle>
            <TradesAndOrders o={orders.data} x={extra.data} preset={range.preset} />
            <SectionTitle>Customers and invoices{d.invoicesUntil ? ` · invoice figures from Zoho, to ${dayLabel(d.invoicesUntil)}` : ""}</SectionTitle>
            {customers.data && <KpiRow kpis={customers.data.kpis} />}
            <SheetVsBooks d={d} />
            <div className="grid gap-4 xl:grid-cols-2">
                <ChartCard title="Top customers" description="By tradesheet receipts in the range">
                    {d.topCustomers.length === 0 ? <Empty>No paid trades in this range.</Empty> : <RankedBars data={d.topCustomers} format={fmt.eurCompact} />}
                </ChartCard>
                <ChartCard title="Invoice status" description={`All Zoho invoices${d.invoicesUntil ? `, to ${dayLabel(d.invoicesUntil)}` : ""}. BC customer payments come later.`}>
                    <Donut data={d.invoiceStatus} center={fmt.count(d.invoiceStatus.reduce((a, s) => a + s.value, 0))} sub="invoices" format={fmt.count} size={260} />
                </ChartCard>
            </div>
        </div>
    )
}

const BRANCH_COLOR: Record<string, string> = {
    DU: "#2a78d6",
    BL: "oklch(0.68 0.16 150)",
    CO: "oklch(0.62 0.21 27)",
    BC: "oklch(0.62 0.18 300)",
    Other: "color-mix(in oklab, var(--foreground) 40%, var(--card))",
}

function MoneyByMonth({ d }: { d: MoneyAnalytics }) {
    const [measure, setMeasure] = useState<Measure>("profit")
    const [colorBy, setColorBy] = useState<"metal" | "branch">("metal")
    const [view, setView] = useState<"month" | "day">("month")
    const rows = view === "month" ? d.months.map((r) => ({ key: r.month, ...r })) : d.days.map((r) => ({ key: r.day, ...r }))
    const keys = [...new Set(rows.map((r) => r.key))].sort()
    const branches = [...new Set(rows.map((r) => r.branch))].sort((a, b) => (a === "Other" ? 1 : b === "Other" ? -1 : a.localeCompare(b)))
    const metals = METALS.filter((m) => rows.some((r) => r.metal === m))
    const field = measure === "margin" ? "profit" : measure
    const data = keys.map((key) => {
        const mine = rows.filter((r) => r.key === key)
        const sum = mine.reduce((a, r) => addInto(a, r), { ...ZERO })
        const row: Record<string, number | string> = { key, margin: sum.marginReceipts > 0 ? (sum.marginProfit / sum.marginReceipts) * 100 : 0 }
        for (const m of metals) row[m] = mine.filter((r) => r.metal === m).reduce((a, r) => a + r[field], 0)
        for (const b of branches) row[`b_${b}`] = mine.filter((r) => r.branch === b).reduce((a, r) => a + r[field], 0)
        return row
    })
    const xFormat = view === "month" ? monthLabel : dayLabel
    const label = MEASURES.find((m) => m.id === measure)!.label
    const series =
        colorBy === "metal"
            ? metals.map((m) => ({ key: m, label: titleCase(m), color: METAL_COLOR[m] }))
            : branches.map((b) => ({ key: `b_${b}`, label: BRANCH[b] ?? b, color: BRANCH_COLOR[b] ?? BRANCH_COLOR.Other }))
    return (
        <ChartCard
            title={view === "month" ? "Money by month" : "Money by day, this month"}
            description={`${label}${measure === "margin" ? "" : `, split by ${colorBy}`} · from the tradesheet`}
            action={
                <div className="flex flex-wrap justify-end gap-2">
                    <ToggleGroup type="single" variant="outline" size="sm" value={measure} onValueChange={(v) => v && setMeasure(v as Measure)} aria-label="Measure">
                        {MEASURES.map((m) => (
                            <ToggleGroupItem key={m.id} value={m.id} className="px-2.5 text-xs">{m.label}</ToggleGroupItem>
                        ))}
                    </ToggleGroup>
                    {measure !== "margin" && (
                        <FlipButton<"metal" | "branch"> options={[{ value: "metal", label: "By metal" }, { value: "branch", label: "By branch" }]} value={colorBy} onChange={setColorBy} />
                    )}
                    <FlipButton<"month" | "day"> options={[{ value: "month", label: "By month" }, { value: "day", label: "By day, this month" }]} value={view} onChange={setView} />
                </div>
            }
        >
            {data.length === 0 ? (
                <Empty>No trades in this range.</Empty>
            ) : measure === "margin" ? (
                <TimeLine data={data} xKey="key" xFormat={xFormat} series={[{ key: "margin", label: "Margin", color: SINGLE }]} format={(n) => `${n.toFixed(1)}%`} />
            ) : (
                <Columns data={data} xKey="key" xFormat={xFormat} stacked series={series} format={fmt.eurCompact} />
            )}
        </ChartCard>
    )
}

type Split = "metal" | "branch" | "both"

function MoneyFlow({ d }: { d: MoneyAnalytics }) {
    const [split, setSplit] = useState<Split>("metal")
    const [hedgeAlways, setHedgeAlways] = useState(false)
    const total = d.months.reduce((a, r) => addInto(a, r), { ...ZERO })
    const outflows = total.costs + total.vat + total.profit + total.notCosted
    const residual = total.receipts - outflows
    const showHedge = hedgeAlways || Math.abs(residual) > total.receipts * 0.01
    // Receipts are the source; when hedging adds money (outflows exceed receipts) it joins them in a "Money in" step.
    const hedgeIn = showHedge && residual < 0
    const nodes: SankeyNode[] = [{ id: "receipts", label: "Customer receipts", column: 0, color: "var(--chart-2)" }]
    const links: SankeyLink[] = []
    const src = hedgeIn ? "in" : "receipts"
    const shift = hedgeIn ? 1 : 0
    if (hedgeIn) {
        nodes.push({ id: "hedgeIn", label: "Hedging & rounding", column: 0, color: "var(--muted-foreground)" })
        nodes.push({ id: "in", label: "Money in", column: 1, color: "var(--foreground)" })
        links.push({ from: "hedgeIn", to: "in", value: -residual })
        links.push({ from: "receipts", to: "in", value: total.receipts })
    }
    const out: [string, string, number, string][] = [
        ["cost", "Cost of metal", total.costs, "color-mix(in oklab, var(--foreground) 45%, var(--card))"],
        ["vat", "VAT due", total.vat, "var(--chart-3)"],
        ["profit", "Gross profit", total.profit, "var(--status-ok)"],
        ["notCosted", "Not yet costed", total.notCosted, "var(--chart-4)"],
    ]
    if (showHedge && residual > 0) out.push(["hedgeOut", "Hedging & rounding", residual, "var(--muted-foreground)"])
    for (const [id, label, value, color] of out) {
        if (value <= 0) continue
        nodes.push({ id, label, column: 1 + shift, color })
        links.push({ from: src, to: id, value })
    }
    // Cost and profit each split the same way: by metal, by branch, or metal then branch.
    const branches = [...new Set(d.months.map((r) => r.branch))]
    const sources: { id: string; field: "costs" | "profit"; word: string }[] = [
        { id: "cost", field: "costs", word: "cost" },
        { id: "profit", field: "profit", word: "profit" },
    ]
    for (const src of sources) {
        if (!nodes.some((n) => n.id === src.id)) continue
        const sum = (f: (r: MoneyAnalytics["months"][number]) => boolean) => d.months.filter(f).reduce((a, r) => a + r[src.field], 0)
        const byMetal = METALS.map((m) => ({ m, v: sum((r) => r.metal === m) })).filter((x) => x.v > 0)
        if (split === "metal" || split === "both") {
            for (const { m, v } of byMetal) {
                nodes.push({ id: `${src.id}:m:${m}`, label: `${titleCase(m)} ${src.word}`, column: 2 + shift, color: METAL_COLOR[m] })
                links.push({ from: src.id, to: `${src.id}:m:${m}`, value: v })
            }
        }
        if (split === "branch") {
            for (const br of branches) {
                const v = sum((r) => r.branch === br)
                if (v <= 0) continue
                nodes.push({ id: `${src.id}:b:${br}`, label: `${BRANCH[br] ?? br} ${src.word}`, column: 2 + shift, color: "var(--sequential)" })
                links.push({ from: src.id, to: `${src.id}:b:${br}`, value: v })
            }
        }
        if (split === "both") {
            for (const br of branches) {
                const parts = byMetal.map(({ m }) => ({ m, v: sum((r) => r.branch === br && r.metal === m) })).filter((x) => x.v > 0)
                if (parts.length === 0) continue
                nodes.push({ id: `${src.id}:b:${br}`, label: `${BRANCH[br] ?? br} ${src.word}`, column: 3 + shift, color: "var(--sequential)" })
                for (const { m, v } of parts) links.push({ from: `${src.id}:m:${m}`, to: `${src.id}:b:${br}`, value: v })
            }
        }
    }
    return (
        <ChartCard
            title="Money flow"
            description="Where the customer receipts in the range went, with cost and profit split by metal or branch · from the tradesheet"
            action={
                <div className="flex flex-wrap justify-end gap-2">
                    <ToggleGroup type="single" variant="outline" size="sm" value={split} onValueChange={(v) => v && setSplit(v as Split)} aria-label="Split cost and profit by">
                        <ToggleGroupItem value="metal" className="px-2.5 text-xs">By metal</ToggleGroupItem>
                        <ToggleGroupItem value="branch" className="px-2.5 text-xs">By branch</ToggleGroupItem>
                        <ToggleGroupItem value="both" className="px-2.5 text-xs">Metal → branch</ToggleGroupItem>
                    </ToggleGroup>
                    <Button size="sm" variant={hedgeAlways ? "default" : "outline"} aria-pressed={hedgeAlways} className="h-8 cursor-pointer text-xs" onClick={() => setHedgeAlways(!hedgeAlways)}>
                        Always show hedging
                    </Button>
                </div>
            }
        >
            {total.receipts <= 0 ? (
                <Empty>No receipts in this range.</Empty>
            ) : (
                <>
                    <Sankey nodes={nodes} links={links} format={fmt.eurCompact} minWidth={split === "both" ? 1040 : 760} height={split === "metal" ? 320 : 380} />
                    <p className="text-muted-foreground text-xs">
                        Hedging & rounding: {fmt.eurCompact(residual)} ({fmt.pct(Math.abs(residual) / total.receipts, 2)} of receipts){showHedge ? "" : ", hidden because it is under 1%"}. Profit is small next to cost, so its split is thin; hover a band for its amount.
                    </p>
                </>
            )}
        </ChartCard>
    )
}

function ProfitCalendar({ d }: { d: MoneyAnalytics }) {
    const [which, setWhich] = useState<"profit" | "invoiced">("profit")
    return (
        <ChartCard
            title={which === "profit" ? "Profit per day" : "Invoiced per day"}
            description="Darker = more, from the tradesheet"
            action={
                <FlipButton<"profit" | "invoiced"> options={[{ value: "profit", label: "Profit" }, { value: "invoiced", label: "Invoiced" }]} value={which} onChange={setWhich} />
            }
        >
            <CalendarHeatmap days={d.calendar.map((c) => ({ day: c.day, value: Math.max(0, c[which]) }))} from={d.period.current.from} to={d.period.current.to} format={fmt.eur} />
        </ChartCard>
    )
}

function QuoteRate({ d }: { d: MoneyAnalytics }) {
    const thisMonth = new Date().toISOString().slice(0, 7)
    const data = d.quotes.map((q) => {
        const rate = q.quotes > 0 ? (q.converted / q.quotes) * 100 : null
        const settled = q.month < thisMonth
        return { month: q.month, rate: settled ? rate : null, open: !settled || q.month === d.quotes.filter((x) => x.month < thisMonth).at(-1)?.month ? rate : null, quotes: q.quotes }
    })
    const total = d.quotes.reduce((a, q) => ({ quotes: a.quotes + q.quotes, converted: a.converted + q.converted }), { quotes: 0, converted: 0 })
    return (
        <ChartCard title="Quote to invoice" description={`Share of quotes that became paid orders within 7 days, by month. ${fmt.count(total.converted)} of ${fmt.count(total.quotes)} in the range.`}>
            {data.length === 0 ? (
                <Empty>No quotes in this range.</Empty>
            ) : (
                <>
                    <TimeLine
                        data={data}
                        xKey="month"
                        xFormat={monthLabel}
                        series={[
                            { key: "rate", label: "Converted", color: SINGLE },
                            { key: "open", label: "This month, still open", color: SINGLE, dashed: true },
                        ]}
                        format={(n) => `${n.toFixed(0)}%`}
                    />
                    <p className="text-muted-foreground text-xs">A same-day sale counts as a quote converted that day. Re-quotes to one customer within 7 days count once. Months with no quote rows are left out.</p>
                </>
            )}
        </ChartCard>
    )
}

const OZ = 31.1034768
const OZ_LABELS: [number, string][] = [[0.05, "1/20oz"], [0.1, "1/10oz"], [0.25, "1/4oz"], [0.5, "1/2oz"], [1, "1oz"], [2, "2oz"], [5, "5oz"], [10, "10oz"], [1000 / OZ, "1kg"]]
function weightLabel(grams: number | null, name: string): string | null {
    if (/sovereign/i.test(name)) return /half/i.test(name) ? "Half sovereign" : "Sovereign"
    if (grams == null) {
        const m = name.match(/(\d+\/\d+|\d+(?:\.\d+)?)\s*oz/i)
        if (!m) return null
        const [a, b] = m[1].split("/").map(Number)
        grams = (b ? a / b : a) * OZ
    }
    const oz = grams / OZ
    const hit = OZ_LABELS.find(([v]) => Math.abs(oz - v) / v < 0.03)
    return hit ? hit[1] : `${grams < 10 ? grams.toFixed(1) : Math.round(grams)}g`
}
const isCoin = (p: { product: string; category: string | null }) => p.category === "COIN" || (p.category !== "BAR" && !/\bbar\b/i.test(p.product))

type Item = { id: string; name: string; metal: AnalyticsMetal; trades: number; qty: number; receipts: number; marginProfit: number; marginReceipts: number; members: string[] }

function RevenueByProduct({ d }: { d: MoneyAnalytics }) {
    const [view, setView] = useState<"map" | "list">("map")
    const [picked, setPicked] = useState<string | null>(null)
    const [drill, setDrill] = useState<string | null>(null)
    // Coins of one weight are one tile ("1oz coins"); a tap opens the designs inside. Bars stay one tile each.
    const items = useMemo(() => {
        const map = new Map<string, Item>()
        for (const p of d.products) {
            const w = isCoin(p) ? weightLabel(p.weight, p.product) : null
            const id = w ? `${p.metal}|coins|${w}` : `${p.metal}|${p.product}`
            const it = map.get(id) ?? { id, name: w ? (w.endsWith("sovereign") || w === "Sovereign" ? `${w}s` : `${w} coins`) : p.product, metal: p.metal, trades: 0, qty: 0, receipts: 0, marginProfit: 0, marginReceipts: 0, members: [] }
            it.trades += p.trades
            it.qty += p.qty
            it.receipts += p.receipts
            it.marginProfit += p.marginProfit
            it.marginReceipts += p.marginReceipts
            it.members.push(p.product)
            map.set(id, it)
        }
        return [...map.values()].sort((a, b) => b.receipts - a.receipts)
    }, [d.products])
    const group = drill ? items.find((i) => i.id === drill) : null
    const shown: Item[] = group
        ? d.products
              .filter((p) => p.metal === group.metal && group.members.includes(p.product))
              .map((p) => ({ id: `${p.metal}|${p.product}`, name: p.product, metal: p.metal, trades: p.trades, qty: p.qty, receipts: p.receipts, marginProfit: p.marginProfit, marginReceipts: p.marginReceipts, members: [p.product] }))
        : items.slice(0, 30)
    const pick = shown.find((p) => p.id === picked)
    const select = (id: string) => {
        const it = shown.find((i) => i.id === id)
        if (!group && it && it.members.length > 1) {
            setDrill(id)
            setPicked(null)
            return
        }
        setPicked(id === picked ? null : id)
    }
    const margin = (i: Item) => (i.marginReceipts > 0 ? fmt.pct(i.marginProfit / i.marginReceipts) : "–")
    return (
        <ChartCard
            title="Revenue by product"
            description={group ? `${group.name}, ${titleCase(group.metal).toLowerCase()}: by design` : "Tradesheet receipts in the range · coins grouped by weight, tap a group to see its designs"}
            action={
                <div className="flex flex-wrap justify-end gap-2">
                    {group && (
                        <Button size="sm" variant="outline" className="h-8 cursor-pointer text-xs" onClick={() => { setDrill(null); setPicked(null) }}>
                            ← All products
                        </Button>
                    )}
                    <FlipButton<"map" | "list"> options={[{ value: "map", label: "Treemap" }, { value: "list", label: "List" }]} value={view} onChange={setView} />
                </div>
            }
        >
            {shown.length === 0 ? (
                <Empty>No paid trades in this range.</Empty>
            ) : view === "map" ? (
                <>
                    <TreeMap data={shown.map((p) => ({ id: p.id, group: titleCase(p.metal), name: p.name, value: p.receipts, color: METAL_COLOR[p.metal] }))} format={fmt.eurCompact} onSelect={select} selected={picked} />
                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                        <span className="text-muted-foreground">Tap a tile, or pick</span>
                        <Select value={picked ?? ""} onValueChange={select}>
                            <SelectTrigger size="sm" className="w-64 text-xs" aria-label="Product">
                                <SelectValue placeholder="Pick a product" />
                            </SelectTrigger>
                            <SelectContent>
                                {shown.map((p) => (
                                    <SelectItem key={p.id} value={p.id}>{p.name} · {titleCase(p.metal)}</SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                    {pick && (
                        <table className="w-full text-sm">
                            <tbody className="tabular-nums">
                                <tr>
                                    <td className="py-1.5 font-medium">{pick.name} · {titleCase(pick.metal)}</td>
                                    <td className="text-right">{fmt.count(pick.trades)} trades</td>
                                    <td className="text-right">{fmt.count(pick.qty)} pieces</td>
                                    <td className="text-right">{fmt.eur(pick.receipts)}</td>
                                    <td className="text-right">margin {margin(pick)}</td>
                                </tr>
                            </tbody>
                        </table>
                    )}
                </>
            ) : (
                <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                        <thead className="text-muted-foreground text-xs">
                            <tr className="border-b">
                                <th className="py-1.5 text-left font-medium">Product</th>
                                <th className="text-right font-medium">Trades</th>
                                <th className="text-right font-medium">Pieces</th>
                                <th className="text-right font-medium">Receipts</th>
                                <th className="text-right font-medium">Margin</th>
                            </tr>
                        </thead>
                        <tbody className="tabular-nums">
                            {shown.map((p) => (
                                <tr key={p.id} className={cn("border-b last:border-0", p.members.length > 1 && "cursor-pointer hover:bg-muted/50")} onClick={p.members.length > 1 ? () => setDrill(p.id) : undefined}>
                                    <td className="py-1.5">
                                        <span className="mr-1.5 inline-block size-2 rounded-full" style={{ background: METAL_COLOR[p.metal] }} aria-hidden />
                                        {p.name}
                                        {p.members.length > 1 && <span className="text-muted-foreground"> · {p.members.length} designs ›</span>}
                                    </td>
                                    <td className="text-right">{fmt.count(p.trades)}</td>
                                    <td className="text-right">{fmt.count(p.qty)}</td>
                                    <td className="text-right">{fmt.eur(p.receipts)}</td>
                                    <td className="text-right">{margin(p)}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
        </ChartCard>
    )
}

function SheetVsBooks({ d }: { d: MoneyAnalytics }) {
    const total = d.books.reduce((a, b) => ({ matched: a.matched + b.matched, sheetOnly: a.sheetOnly + b.sheetOnly, booksOnly: a.booksOnly + b.booksOnly }), { matched: 0, sheetOnly: 0, booksOnly: 0 })
    return (
        <ChartCard
            title="Sheet vs books"
            description="Invoiced tradesheet rows against Zoho invoices and BC sales, by month"
            notes={d.notes}
            chart="books"
            action={
                <Button asChild size="sm" variant="outline" className="h-8 text-xs">
                    <Link to="/import?tab=review">Open Import → Review</Link>
                </Button>
            }
        >
            {d.books.length === 0 ? (
                <Empty>No invoiced rows in this range.</Empty>
            ) : (
                <>
                    <Columns
                        data={d.books}
                        xKey="month"
                        xFormat={monthLabel}
                        stacked
                        series={[
                            { key: "matched", label: "Matched", color: "var(--status-ok)" },
                            { key: "sheetOnly", label: "Sheet only", color: "var(--metal-platinum)" },
                            { key: "booksOnly", label: "Books only", color: "var(--sequential)" },
                        ]}
                        format={fmt.eurCompact}
                    />
                    <p className="text-muted-foreground text-xs tabular-nums">
                        In the range: {fmt.eurCompact(total.matched)} matched, {fmt.eurCompact(total.sheetOnly)} on the sheet with no invoice linked, {fmt.eurCompact(total.booksOnly)} in the books with no sheet row linked.
                    </p>
                </>
            )}
        </ChartCard>
    )
}

// ── Stock & orders ─────────────────────────────────────────────────────────────────────────────────────────────────

/** One colour per trade state and per order status, used by both the donut and the bar views. */
const STATE_COLOR: Record<string, string> = {
    QUOTE: "#2a78d6",
    HEDGED: "oklch(0.75 0.15 75)",
    INVOICED: "oklch(0.68 0.16 150)",
    DEFERRED: "oklch(0.62 0.18 300)",
    UNKNOWN: "color-mix(in oklab, var(--foreground) 40%, var(--card))",
}
const STATUS_COLOR: Record<string, string> = {
    ORDERED: "#2a78d6",
    ARRIVED: "oklch(0.72 0.13 200)",
    ALLOCATED: "oklch(0.75 0.15 75)",
    BAGGED: "oklch(0.62 0.18 300)",
    COLLECTED: "oklch(0.68 0.16 150)",
    MISSING: "oklch(0.62 0.21 27)",
}
const titledColors = (map: Record<string, string>) => Object.fromEntries(Object.entries(map).map(([k, v]) => [titleCase(k), v]))
const BUCKETS = [
    { label: "0–7 days", min: 0, max: 7 },
    { label: "8–30 days", min: 8, max: 30 },
    { label: "31–90 days", min: 31, max: 90 },
    { label: "90+ days", min: 91, max: Infinity },
]

function TradesAndOrders({ o, x, preset }: { preset: string; o: NonNullable<ReturnType<typeof useAnalyticsTab<"orders">>["data"]>; x: NonNullable<ReturnType<typeof useAnalyticsTab<"stockExtra">>["data"]> }) {
    // Read-only here; the date is edited in Admin.
    const held = useHeldCutoff()
    const cutoff = held.cutoff?.date
    const [stateView, setStateView] = useState<"donut" | "months">("donut")
    const [statusView, setStatusView] = useState<"donut" | "bars">("donut")
    const statusTotal = o.orderItemStatus.reduce((a, s) => a + s.value, 0)
    const tradeTotal = o.tradeStates.reduce((a, s) => a + s.value, 0)
    const states = [...new Set(x.statesByMonth.map((s) => s.state))]
    const stateMonths = [...new Set(x.statesByMonth.map((s) => s.month))].map((month) => ({
        month,
        ...Object.fromEntries(states.map((st) => [st, x.statesByMonth.find((s) => s.month === month && s.state === st)?.trades ?? 0])),
    }))
    const todayMs = Date.parse(`${x.today}T00:00:00Z`)
    const counted = cutoff ? x.held.filter((h) => h.day >= cutoff) : []
    const older = cutoff ? x.held.filter((h) => h.day < cutoff) : []
    const buckets = BUCKETS.map((b) => {
        const rows = counted.filter((h) => {
            const age = Math.round((todayMs - Date.parse(`${h.day}T00:00:00Z`)) / 86_400_000)
            return age >= b.min && age <= b.max
        })
        return { label: b.label, trades: rows.reduce((a, r) => a + r.trades, 0), receipts: rows.reduce((a, r) => a + r.receipts, 0) }
    })
    const olderTrades = older.reduce((a, r) => a + r.trades, 0)
    const olderReceipts = older.reduce((a, r) => a + r.receipts, 0)
    return (
        <>
            {/* Quotes are covered by the Quote to invoice chart above, so the quote KPI is left out. */}
            <KpiRow kpis={o.kpis.filter((k) => !k.key.toLowerCase().includes("quote"))} />
            <div className="grid gap-4 xl:grid-cols-2">
                <ChartCard
                    title="Trades by state"
                    description="Tradesheet rows dated in the range"
                    action={
                        <FlipButton<"donut" | "months"> options={[{ value: "donut", label: "Donut" }, { value: "months", label: "Bars" }]} value={stateView} onChange={setStateView} />
                    }
                >
                    {tradeTotal === 0 ? (
                        <Empty>No trades in this range.</Empty>
                    ) : stateView === "donut" ? (
                        <Donut data={o.tradeStates.map((s) => ({ label: titleCase(s.label), value: s.value }))} center={fmt.count(tradeTotal)} sub="trades" format={fmt.count} colors={titledColors(STATE_COLOR)} size={260} />
                    ) : (
                        preset === "month" || preset === "30d" ? (
                        <ColorColumns data={o.tradeStates.map((t) => ({ label: titleCase(t.label), value: t.value, color: STATE_COLOR[t.label.toUpperCase()] ?? SINGLE }))} format={fmt.count} />
                    ) : (
                        <Columns data={stateMonths} xKey="month" xFormat={monthLabel} stacked series={states.map((st) => ({ key: st, label: titleCase(st), color: STATE_COLOR[st] ?? "var(--chart-5)" }))} format={fmt.count} />
                    )
                    )}
                </ChartCard>
                <ChartCard
                    title="Orders by status"
                    description="All items on the orders sheet, now"
                    action={
                        <FlipButton<"donut" | "bars"> options={[{ value: "donut", label: "Donut" }, { value: "bars", label: "Bars" }]} value={statusView} onChange={setStatusView} />
                    }
                >
                    {statusTotal === 0 ? (
                        <Empty>No order items.</Empty>
                    ) : statusView === "donut" ? (
                        <Donut data={o.orderItemStatus.map((s) => ({ label: titleCase(s.label), value: s.value }))} center={fmt.count(statusTotal)} sub="items" format={fmt.count} colors={titledColors(STATUS_COLOR)} size={260} />
                    ) : (
                        <ColorBars data={o.orderItemStatus.map((s) => ({ label: titleCase(s.label), value: s.value, color: STATUS_COLOR[s.label.toUpperCase()] ?? SINGLE }))} format={fmt.count} />
                    )}
                </ChartCard>
            </div>
            <div className="grid gap-4 xl:grid-cols-2">
                <ChartCard title="Goods held for customers, by age" description={`Paid and not collected, by days since the trade · ${cutoff ? `counted from ${dayLabel(cutoff)}` : "cut-off date not available"} (Admin · Ops)`}>
                    {!cutoff ? (
                        held.loading ? <TabSkeleton /> : <Empty>The held cut-off date couldn&apos;t be loaded.</Empty>
                    ) : (
                        <Columns data={buckets} xKey="label" series={[{ key: "trades", label: "Trades", color: SINGLE }]} format={fmt.count} />
                    )}
                    {cutoff && <p className="text-muted-foreground text-xs tabular-nums">
                        {buckets.map((b) => `${b.label}: ${fmt.eurCompact(b.receipts)}`).join(" · ")}
                    </p>}
                    {cutoff && olderTrades > 0 && (
                        <details className="text-xs">
                            <summary className="text-muted-foreground cursor-pointer">
                                Cleanup list: {fmt.count(olderTrades)} paid trades before {dayLabel(cutoff)} are not marked collected ({fmt.eurCompact(olderReceipts)})
                            </summary>
                            <ul className="mt-1 max-h-48 divide-y overflow-y-auto tabular-nums">
                                {[...new Set(older.map((h) => h.day.slice(0, 7)))].reverse().map((m) => {
                                    const rows = older.filter((h) => h.day.startsWith(m))
                                    return (
                                        <li key={m} className="flex justify-between py-1">
                                            <span>{monthLabel(m)}</span>
                                            <span>{fmt.count(rows.reduce((a, r) => a + r.trades, 0))} trades · {fmt.eurCompact(rows.reduce((a, r) => a + r.receipts, 0))}</span>
                                        </li>
                                    )
                                })}
                            </ul>
                        </details>
                    )}
                </ChartCard>
                <ChartCard title="Average time per step" description="From one recorded step to the next · kept for now, decide later">
                    {o.stepHours.length === 0 ? (
                        <Empty>No steps recorded in this range.</Empty>
                    ) : (
                        <RankedBars data={o.stepHours.map((s) => ({ label: `${STEP_LABEL[s.from]} → ${STEP_LABEL[s.to]}`, value: s.hours }))} format={fmt.hours} />
                    )}
                </ChartCard>
            </div>
        </>
    )
}

/** Fine grams from a stock line's variant: "1oz", "1/10oz", "100g", "1kg", "30g". Null when it names no weight. */
function variantGrams(variant: string): number | null {
    const kg = variant.match(/(\d+(?:\.\d+)?)\s*kg/i)
    if (kg) return Number(kg[1]) * 1000
    const frac = variant.match(/(\d+)\/(\d+)\s*oz/i)
    if (frac) return (Number(frac[1]) / Number(frac[2])) * OZ
    const oz = variant.match(/(\d+(?:\.\d+)?)\s*oz/i)
    if (oz) return Number(oz[1]) * OZ
    const g = variant.match(/(\d+(?:\.\d+)?)\s*g\b/i)
    if (g) return Number(g[1])
    return null
}

function Stock({ range }: { range: Range }) {
    const inventory = useAnalyticsTab("inventory", range.preset)
    const extra = useAnalyticsTab("stockExtra", range.preset)
    const market = useMarketData({ quiet: true })
    const [measure, setMeasure] = useState<"pieces" | "value">("pieces")
    if (inventory.isPending) return <TabSkeleton />
    if (inventory.isError) return <TabError onRetry={() => void inventory.refetch()} />
    const inv = inventory.data
    const out = inv.low.filter((l) => l.qty <= 0)
    // Value at today's spot: pieces × fine weight × spot per gram. Lines whose description names no weight are left out and counted.
    const perGram = Object.fromEntries(market.spotPrices.map((p) => [p.metalType, p.priceEur / OZ]))
    const valued = new Map<string, { metal: string; family: string; value: number }>()
    let unvalued = 0
    for (const l of extra.data?.lines ?? []) {
        const g = variantGrams(l.variant)
        if (g == null || !perGram[l.metal]) {
            unvalued += l.qty
            continue
        }
        const key = `${l.metal}|${l.family}`
        const v = valued.get(key) ?? { metal: l.metal, family: l.family, value: 0 }
        v.value += l.qty * g * perGram[l.metal]
        valued.set(key, v)
    }
    const totalValue = [...valued.values()].reduce((a, v) => a + v.value, 0)
    return (
        <div className="space-y-4">
            {/* Low stock isn't tracked any more (no low marks); out of stock is. */}
            <KpiRow kpis={inv.kpis.filter((k) => k.key !== "low")} />
            <div className="grid gap-4 xl:grid-cols-2">
                <ChartCard
                    title="What the stock is made of"
                    description={measure === "pieces" ? "Pieces by metal, then product family" : `Value at today's spot, by metal then family · ${fmt.eurCompact(totalValue)} in all`}
                    action={
                        <FlipButton<"pieces" | "value"> options={[{ value: "pieces", label: "Pieces" }, { value: "value", label: "Value at spot" }]} value={measure} onChange={setMeasure} />
                    }
                >
                    {inv.tree.length === 0 ? (
                        <Empty>No stock lines.</Empty>
                    ) : measure === "pieces" ? (
                        <TreeMap data={inv.tree.map((t) => ({ group: titleCase(t.metal), name: t.family, value: t.qty, color: METAL_COLOR[t.metal] ?? "var(--chart-1)" }))} format={(n) => `${fmt.count(n)} pieces`} />
                    ) : extra.isError ? (
                        <Empty>Stock values couldn&apos;t be loaded.</Empty>
                    ) : extra.isPending || market.loading ? (
                        <TabSkeleton />
                    ) : valued.size === 0 ? (
                        <Empty>{market.spotPrices.length === 0 ? "No spot prices yet to value the stock at." : "No stock line has a weight in its description."}</Empty>
                    ) : (
                        <>
                            <TreeMap data={[...valued.values()].map((v) => ({ group: titleCase(v.metal), name: v.family, value: v.value, color: METAL_COLOR[v.metal] ?? "var(--chart-1)" }))} format={fmt.eurCompact} />
                            {unvalued > 0 && <p className="text-muted-foreground text-xs">{fmt.count(unvalued)} pieces have no weight in their description and are left out of the value.</p>}
                        </>
                    )}
                </ChartCard>
                <ChartCard title="Out of stock" description="Stock lines with no pieces left, by branch">
                    {out.length === 0 ? (
                        <Empty>Nothing is out of stock.</Empty>
                    ) : (
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Branch</TableHead>
                                    <TableHead>Product</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {out.map((l) => (
                                    <TableRow key={`${l.branch}:${l.product}`}>
                                        <TableCell>{l.branch}</TableCell>
                                        <TableCell>{l.product}</TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    )}
                </ChartCard>
            </div>
            <ChartCard title="Stock movements per day" description="Pieces in above the line, out below; the line is the day's net" notes={inv.notes} chart="movementsByDay">
                {inv.movementsByDay.length === 0 ? (
                    <Empty>{inv.movementsSince ? `Movements are recorded from ${dayLabel(inv.movementsSince)}.` : "No movements recorded yet."}</Empty>
                ) : (
                    <DivergingBars data={inv.movementsByDay} format={fmt.count} />
                )}
            </ChartCard>
        </div>
    )
}
