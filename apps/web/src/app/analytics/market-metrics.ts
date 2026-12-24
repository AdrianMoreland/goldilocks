import type { AnalyticsMetal, PricingAnalytics } from "@goldilocks/shared-types"

/** Pure maths behind the Market metrics block. Nothing here touches React or the network. */

export type SpotRow = PricingAnalytics["spot"][number]
export type Pair = { num: AnalyticsMetal; den: AnalyticsMetal }

const usable = (v: number | null | undefined): v is number => typeof v === "number" && Number.isFinite(v) && v > 0

/** One metal's closes in date order, with gaps (no close that day) kept as null. */
export function closesOf(spot: SpotRow[], metal: AnalyticsMetal): { day: string; close: number | null }[] {
    return [...spot].sort((a, b) => a.day.localeCompare(b.day)).map((r) => ({ day: r.day, close: usable(r[metal]) ? r[metal] : null }))
}

/** num ÷ den per day; null when either close is missing (never carries a stale close forward). */
export function ratioSeries(spot: SpotRow[], pair: Pair): { day: string; value: number | null }[] {
    return [...spot]
        .sort((a, b) => a.day.localeCompare(b.day))
        .map((r) => ({ day: r.day, value: usable(r[pair.num]) && usable(r[pair.den]) ? r[pair.num]! / r[pair.den]! : null }))
}

export function average(values: (number | null | undefined)[]): number | null {
    const v = values.filter((x): x is number => typeof x === "number" && Number.isFinite(x))
    return v.length === 0 ? null : v.reduce((a, b) => a + b, 0) / v.length
}

export function latest<T extends { value: number | null }>(rows: T[]): T | null {
    for (let i = rows.length - 1; i >= 0; i--) if (rows[i].value !== null) return rows[i]
    return null
}

/** Sample standard deviation (n − 1); null under two observations. */
export function stdDev(values: number[]): number | null {
    if (values.length < 2) return null
    const m = values.reduce((a, b) => a + b, 0) / values.length
    return Math.sqrt(values.reduce((a, b) => a + (b - m) ** 2, 0) / (values.length - 1))
}

export const TRADING_DAYS = 252

/**
 * Rolling volatility in percent: the standard deviation of daily log returns over the last `window` rows, times
 * √tradingDays. A return needs a close on both consecutive rows, so a gap drops that return rather than bridging it.
 * A row's value stays null until its window holds at least `minReturns` returns.
 */
export function rollingVolatility(
    closes: { day: string; close: number | null }[],
    { window = 30, minReturns = 10, tradingDays = TRADING_DAYS }: { window?: number; minReturns?: number; tradingDays?: number } = {},
): { day: string; value: number | null }[] {
    const returns: (number | null)[] = closes.map((c, i) => {
        const prev = closes[i - 1]?.close
        return i > 0 && usable(c.close) && usable(prev) ? Math.log(c.close / prev) : null
    })
    return closes.map((c, i) => {
        const slice = returns.slice(Math.max(0, i - window + 1), i + 1).filter((r): r is number => r !== null)
        if (slice.length < minReturns) return { day: c.day, value: null }
        const sd = stdDev(slice)
        return { day: c.day, value: sd === null ? null : sd * Math.sqrt(tradingDays) * 100 }
    })
}

/** The Monday (UTC) of the week a day falls in, as YYYY-MM-DD. */
export function weekStart(iso: string): string {
    const d = new Date(`${iso}T00:00:00Z`)
    d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7))
    return d.toISOString().slice(0, 10)
}

/** Mean per week (keyed by its Monday) of the days that have a value; empty weeks are left out. */
export function weeklyAverage(points: { day: string; value: number | null }[]): { week: string; value: number }[] {
    const sums = new Map<string, { sum: number; n: number }>()
    for (const p of points) {
        if (p.value === null || !Number.isFinite(p.value)) continue
        const w = weekStart(p.day)
        const s = sums.get(w) ?? { sum: 0, n: 0 }
        s.sum += p.value
        s.n++
        sums.set(w, s)
    }
    return [...sums.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([week, s]) => ({ week, value: s.sum / s.n }))
}

/** Average list premium per metal and product category; products with no category group under "Other". */
export function premiumByCategory(premiums: PricingAnalytics["premiums"]): { metal: AnalyticsMetal; category: string; premium: number; products: number }[] {
    const groups = new Map<string, { metal: AnalyticsMetal; category: string; sum: number; n: number }>()
    for (const p of premiums) {
        if (!Number.isFinite(p.premium)) continue
        const category = p.category?.trim() || "Other"
        const key = `${p.metal}|${category}`
        const g = groups.get(key) ?? { metal: p.metal, category, sum: 0, n: 0 }
        g.sum += p.premium
        g.n++
        groups.set(key, g)
    }
    return [...groups.values()].map((g) => ({ metal: g.metal, category: g.category, premium: g.sum / g.n, products: g.n }))
}

/**
 * Weekly premium charged against the weekly average list premium on one metal. Both are fractions; the result is in
 * percent. `list` is null in weeks the list history does not cover, and `hasList` says whether to draw it at all
 * (it needs at least two weeks of list history).
 */
export function chargedVsList(
    charged: { week: string; median: number }[],
    listHistory: { day: string; premium: number }[],
): { rows: { week: string; charged: number | null; list: number | null }[]; hasList: boolean } {
    const list = weeklyAverage(listHistory.map((h) => ({ day: h.day, value: h.premium })))
    const hasList = list.length >= 2
    const listByWeek = new Map(list.map((l) => [l.week, l.value]))
    const chargedByWeek = new Map(charged.map((c) => [weekStart(c.week), c.median]))
    const weeks = [...new Set([...chargedByWeek.keys(), ...(hasList ? listByWeek.keys() : [])])].sort()
    return {
        hasList,
        rows: weeks.map((week) => ({
            week,
            charged: chargedByWeek.has(week) ? chargedByWeek.get(week)! * 100 : null,
            list: hasList && listByWeek.has(week) ? listByWeek.get(week)! * 100 : null,
        })),
    }
}

/**
 * The share (0–100) of the other values in the range that the latest one is higher than. Null with fewer than two
 * values, since there is nothing to compare against.
 */
export function percentileOfLatest(rows: { value: number | null }[]): number | null {
    const values = rows.map((r) => r.value).filter((v): v is number => v !== null)
    if (values.length < 2) return null
    const last = values[values.length - 1]
    // Multiply first, so whole percentages come out exact before they are rounded down.
    return (values.slice(0, -1).filter((v) => v < last).length * 100) / (values.length - 1)
}

/**
 * Each metal's change since its first close in the rows, in percent, so metals at very different prices share one
 * axis. A metal whose history starts later is measured from its own first close; days without a close stay null.
 */
export function percentChange(spot: SpotRow[], metals: AnalyticsMetal[]) {
    const base: Partial<Record<AnalyticsMetal, number>> = {}
    const last: Partial<Record<AnalyticsMetal, number>> = {}
    const since: Partial<Record<AnalyticsMetal, string>> = {}
    const rows = [...spot]
        .sort((a, b) => a.day.localeCompare(b.day))
        .map((r) => {
            const row: { day: string } & Partial<Record<AnalyticsMetal, number | null>> = { day: r.day }
            for (const m of metals) {
                const close = r[m]
                if (!usable(close)) {
                    row[m] = null
                    continue
                }
                if (base[m] === undefined) {
                    base[m] = close
                    since[m] = r.day
                }
                row[m] = (close / base[m]! - 1) * 100
                last[m] = row[m]!
            }
            return row
        })
    return { rows, last, since }
}

/** At most about `max` evenly spaced rows, always keeping the first and last, so a chart of many years stays quick to draw. */
export function thinForChart<T>(rows: T[], max = 700): T[] {
    if (rows.length <= max) return rows
    const step = Math.ceil(rows.length / max)
    return rows.filter((_, i) => i === 0 || (rows.length - 1 - i) % step === 0)
}

/**
 * A percentile as a whole percentage, rounded down, so it reads 100% only when the value really is higher than all the
 * others, and 0% only when it is higher than none.
 */
export function percentileText(percentile: number): string {
    return percentile > 0 && percentile < 1 ? "less than 1%" : `${Math.floor(percentile)}%`
}

/**
 * What the price chart shows for its rows. Every figure (the percent base, the averages, the lowest and highest) comes
 * from all the rows; only `drawn` is thinned to about `maxPoints`. In percent view each metal is measured from its own
 * first close, as their histories need not start together.
 */
export function chartSeries<K extends string>(rows: ({ date: string } & Partial<Record<K, number>>)[], keys: readonly K[], percent: boolean, maxPoints = Infinity) {
    type Row = (typeof rows)[number]
    const first = new Map(keys.map((key) => [key, rows.find((row) => row[key] !== undefined)?.[key]]))
    const full = !percent
        ? rows
        : rows.map((row) => {
              const out: Partial<Record<K, number>> = {}
              for (const key of keys) {
                  const base = first.get(key)
                  const value = row[key]
                  if (base !== undefined && value !== undefined) out[key] = (value / base - 1) * 100
              }
              return { date: row.date, ...out } as Row
          })
    const averages: Partial<Record<K, number>> = {}
    const extremes: Partial<Record<K, { min: number; max: number }>> = {}
    for (const key of keys) {
        let sum = 0
        let count = 0
        let min = Infinity
        let max = -Infinity
        for (const row of full) {
            const value = row[key]
            if (value === undefined || !Number.isFinite(value)) continue
            sum += value
            count++
            if (value < min) min = value
            if (value > max) max = value
        }
        if (count === 0) continue
        averages[key] = sum / count
        extremes[key] = { min, max }
    }
    return { drawn: thinForChart(full, maxPoints), averages, extremes }
}
