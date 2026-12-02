import { useMemo, useState } from "react"
import type { AnalyticsMetal, PricingAnalytics, StockExtraAnalytics } from "@goldilocks/shared-types"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { ChartCard, Empty, TabSkeleton } from "./kit"
import { TimeLine } from "./charts"
import { ColorBars } from "./redesign-charts"
import { METAL_COLOR } from "./colors"
import { dayLabel, titleCase } from "../format"
import { average, chargedVsList, closesOf, latest, premiumByCategory, ratioSeries, rollingVolatility, weeklyAverage, type Pair } from "../market-metrics"

const METALS: AnalyticsMetal[] = ["GOLD", "SILVER", "PLATINUM", "PALLADIUM"]
const PAIRS = {
    "GOLD/SILVER": { num: "GOLD", den: "SILVER", short: "Au/Ag", title: "Gold/silver ratio", what: "ounces of silver it takes to buy one ounce of gold" },
    "GOLD/PLATINUM": { num: "GOLD", den: "PLATINUM", short: "Au/Pt", title: "Gold/platinum ratio", what: "ounces of platinum it takes to buy one ounce of gold" },
    "PLATINUM/PALLADIUM": { num: "PLATINUM", den: "PALLADIUM", short: "Pt/Pd", title: "Platinum/palladium ratio", what: "ounces of palladium it takes to buy one ounce of platinum" },
} as const satisfies Record<string, Pair & { short: string; title: string; what: string }>
type PairKey = keyof typeof PAIRS

const pct1 = (n: number) => `${n.toFixed(1)}%`

/** Four small charts worked out in the browser from the pricing data and the weekly premium charged. */
export function MarketMetrics({ d, charged }: { d: PricingAnalytics; charged: { data?: StockExtraAnalytics; isError: boolean } }) {
    return (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <RatioCard spot={d.spot} />
            <VolatilityCard spot={d.spot} />
            <ListPremiumCard premiums={d.premiums} />
            <ChargedVsListCard d={d} charged={charged} />
        </div>
    )
}

function RatioCard({ spot }: { spot: PricingAnalytics["spot"] }) {
    const [pairKey, setPairKey] = useState<PairKey>("GOLD/SILVER")
    const pair = PAIRS[pairKey]
    const rows = useMemo(() => ratioSeries(spot, pair), [spot, pair])
    const avg = average(rows.map((r) => r.value))
    const last = latest(rows)
    return (
        <ChartCard
            title={pair.title}
            description={`How many ${pair.what}, by day. The dashed line is the average over the range.`}
            action={
                <ToggleGroup type="single" variant="outline" size="sm" value={pairKey} onValueChange={(v) => v && setPairKey(v as PairKey)} aria-label="Metal pair">
                    {(Object.keys(PAIRS) as PairKey[]).map((k) => (
                        <ToggleGroupItem key={k} value={k} className="flex-none px-2.5 text-xs" aria-label={PAIRS[k].title}>{PAIRS[k].short}</ToggleGroupItem>
                    ))}
                </ToggleGroup>
            }
        >
            {last && avg !== null ? (
                <>
                    <div className="flex flex-wrap items-baseline gap-x-2">
                        <span className="text-2xl font-semibold tabular-nums">{last.value!.toFixed(2)}</span>
                        <span className="text-muted-foreground text-xs">on {dayLabel(last.day)} · range average {avg.toFixed(2)}</span>
                    </div>
                    <TimeLine curve="linear"
                        data={rows.map((r) => ({ day: r.day, ratio: r.value }))}
                        xKey="day"
                        series={[{ key: "ratio", label: pair.title, color: "var(--chart-1)" }]}
                        format={(n) => n.toFixed(1)}
                        reference={{ value: avg, label: `Average ${avg.toFixed(1)}` }}
                    />
                </>
            ) : (
                <Empty>No days in this range have a close for both metals.</Empty>
            )}
        </ChartCard>
    )
}

function VolatilityCard({ spot }: { spot: PricingAnalytics["spot"] }) {
    const { rows, any } = useMemo(() => {
        const byMetal = METALS.map((m) => ({ m, vol: rollingVolatility(closesOf(spot, m)) }))
        const days = [...spot].sort((a, b) => a.day.localeCompare(b.day)).map((r) => r.day)
        const rows = days.map((day, i) => ({ day, ...Object.fromEntries(byMetal.map(({ m, vol }) => [m, vol[i].value])) }))
        return { rows, any: byMetal.some(({ vol }) => vol.some((v) => v.value !== null)) }
    }, [spot])
    return (
        <ChartCard title="30-day volatility" description="How much each price has been swinging: the spread of daily moves over the last 30 days, scaled to a year. Higher means a choppier market.">
            {any ? (
                <TimeLine curve="linear" data={rows} xKey="day" series={METALS.map((m) => ({ key: m, label: titleCase(m), color: METAL_COLOR[m] }))} format={(n) => `${n.toFixed(0)}%`} />
            ) : (
                <Empty>Not enough daily closes in this range yet: it needs about two weeks of them. Try a longer range.</Empty>
            )}
        </ChartCard>
    )
}

function ListPremiumCard({ premiums }: { premiums: PricingAnalytics["premiums"] }) {
    const groups = useMemo(() => {
        const rows = premiumByCategory(premiums)
        return METALS.map((m) => ({ metal: m, rows: rows.filter((r) => r.metal === m).sort((a, b) => b.premium - a.premium) })).filter((g) => g.rows.length > 0)
    }, [premiums])
    return (
        <ChartCard title="List premium now" description="The premium on today's price list: the average over the products in each metal and category.">
            {groups.length === 0 ? (
                <Empty>No active products have a premium set.</Empty>
            ) : (
                <div className="space-y-3">
                    {groups.map((g) => (
                        <div key={g.metal} className="space-y-1.5">
                            <div className="flex items-center gap-1.5 text-xs font-medium">
                                <span className="inline-block size-2 rounded-full" style={{ background: METAL_COLOR[g.metal] }} aria-hidden />
                                {titleCase(g.metal)}
                            </div>
                            <ColorBars data={g.rows.map((r) => ({ label: r.category, value: r.premium * 100, color: METAL_COLOR[g.metal] }))} format={pct1} />
                        </div>
                    ))}
                </div>
            )}
        </ChartCard>
    )
}

function ChargedVsListCard({ d, charged }: { d: PricingAnalytics; charged: { data?: StockExtraAnalytics; isError: boolean } }) {
    const result = useMemo(() => {
        if (!charged.data) return null
        const weekly = charged.data.premiumCharged.filter((w) => w.metal === "GOLD")
        const list = d.premiumHistory.filter((h) => h.metal === "GOLD")
        return chargedVsList(weekly, list)
    }, [charged.data, d.premiumHistory])
    // Kept for the one-line note: how many weeks of list history exist.
    const listWeeks = weeklyAverage(d.premiumHistory.filter((h) => h.metal === "GOLD").map((h) => ({ day: h.day, value: h.premium }))).length
    return (
        <ChartCard title="Premium charged vs list, gold" description="What customers actually paid over spot each week (median of invoiced sales) against the list premium for the same week.">
            {charged.isError ? (
                <Empty>The premium charged couldn&apos;t be loaded.</Empty>
            ) : !result ? (
                <TabSkeleton />
            ) : result.rows.every((r) => r.charged === null) ? (
                <Empty>No invoiced gold sales in this range.</Empty>
            ) : (
                <>
                    <TimeLine curve="linear"
                        data={result.rows}
                        xKey="week"
                        series={[
                            { key: "charged", label: "Charged", color: METAL_COLOR.GOLD },
                            ...(result.hasList ? [{ key: "list", label: "List", color: "var(--muted-foreground)", dashed: true }] : []),
                        ]}
                        format={pct1}
                    />
                    <p className="text-muted-foreground text-xs">
                        {result.hasList
                            ? "Weeks with fewer than 3 sales are left out of the charged line. The list line is the average over the days the daily snapshot recorded."
                            : `The daily snapshot has ${listWeeks === 0 ? "no weeks" : "under two weeks"} of list premium so far, so only the premium charged is shown (weeks with 3+ sales).`}
                    </p>
                </>
            )}
        </ChartCard>
    )
}
