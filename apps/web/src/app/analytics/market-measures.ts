import type { AnalyticsMetal } from "@goldilocks/shared-types"
import { closesOf, rollingVolatility, TRADING_DAYS, type SpotRow } from "./market-metrics"

/**
 * Pure maths behind the Market measures section. Every function takes all the stored daily closes, never a thinned or
 * ranged copy. "Days" means stored closes; a day without a close for a metal is skipped, not filled in.
 */

export type Close = { day: string; close: number }

/** One metal's recorded closes in date order. */
export function recordedCloses(spot: SpotRow[], metal: AnalyticsMetal): Close[] {
    return closesOf(spot, metal).filter((c): c is Close => c.close !== null)
}

const DAY_MS = 86_400_000
const time = (day: string) => Date.parse(`${day}T00:00:00Z`)
const isoDay = (ms: number) => new Date(ms).toISOString().slice(0, 10)

export function daysBefore(day: string, days: number): string {
    return isoDay(time(day) - days * DAY_MS)
}

/** The latest close date of any series, and the series whose closes stop before it. Each series needs one close. */
export function closeDates<T extends { closes: Close[] }>(series: T[]): { latest: string; behind: (T & { last: string })[] } {
    const ends = series.map((s) => ({ ...s, last: s.closes[s.closes.length - 1].day }))
    const latest = ends.reduce((a, s) => (s.last > a ? s.last : a), "")
    return { latest, behind: ends.filter((s) => s.last < latest) }
}

/** The same day of the month `months` earlier, or that month's last day where it is shorter. */
export function monthsBefore(day: string, months: number): string {
    const [y, m, d] = day.split("-").map(Number)
    const last = new Date(Date.UTC(y, m - months, 0)).getUTCDate()
    return isoDay(Date.UTC(y, m - 1 - months, Math.min(d, last)))
}

/** A gap longer than this before the wanted day means there is no close to compare with. */
const MAX_GAP_DAYS = 10

function closeOnOrBefore(closes: Close[], day: string): Close | null {
    for (let i = closes.length - 1; i >= 0; i--) {
        if (closes[i].day <= day) return time(day) - time(closes[i].day) <= MAX_GAP_DAYS * DAY_MS ? closes[i] : null
    }
    return null
}

export const PERIODS = [
    { id: "1w", label: "1 week", start: (day: string) => daysBefore(day, 7) },
    { id: "1m", label: "1 month", start: (day: string) => monthsBefore(day, 1) },
    { id: "3m", label: "3 months", start: (day: string) => monthsBefore(day, 3) },
    { id: "ytd", label: "This year", start: (day: string) => `${Number(day.slice(0, 4)) - 1}-12-31` },
    { id: "1y", label: "1 year", start: (day: string) => monthsBefore(day, 12) },
    { id: "3y", label: "3 years", start: (day: string) => monthsBefore(day, 36) },
    { id: "5y", label: "5 years", start: (day: string) => monthsBefore(day, 60) },
] as const

/** Change in percent from the close at the start of the period to the last close; null without a close near the start. */
export function changeSince(closes: Close[], start: string): number | null {
    const last = closes.at(-1)
    const base = closeOnOrBefore(closes, start)
    return last && base && base.day < last.day ? (last.close / base.close - 1) * 100 : null
}

export type High = { day: string; close: number; below: number }

/** The highest close from `from` onwards and how far, in percent, the last close is below it (0 at the high). */
export function highSince(closes: Close[], from = ""): High | null {
    const last = closes.at(-1)
    let top: Close | null = null
    for (const c of closes) if (c.day >= from && (top === null || c.close >= top.close)) top = c
    return last && top ? { ...top, below: (1 - last.close / top.close) * 100 } : null
}

/** The 52-week high; null until the history reaches back a year. */
export function yearHigh(closes: Close[]): High | null {
    const last = closes.at(-1)
    if (!last) return null
    const from = monthsBefore(last.day, 12)
    return closeOnOrBefore(closes, from) ? highSince(closes, from) : null
}

/** Average of the last `n` closes and the last close's distance from it in percent; null with fewer than `n`. */
export function movingAverage(closes: Close[], n: number): { average: number; diff: number } | null {
    if (closes.length < n) return null
    const average = closes.slice(-n).reduce((a, c) => a + c.close, 0) / n
    return { average, diff: (closes[closes.length - 1].close / average - 1) * 100 }
}

/** How far each close was below the highest close up to then, in percent (0 or negative). */
export function drawdownSeries(closes: Close[]): { day: string; value: number }[] {
    let peak = 0
    return closes.map((c) => {
        peak = Math.max(peak, c.close)
        return { day: c.day, value: (c.close / peak - 1) * 100 }
    })
}

/** The largest fall from a high to a later low among the closes from `from` onwards; null if the price never fell. */
export function biggestFall(closes: Close[], from = ""): { percent: number; peak: Close; trough: Close } | null {
    let peak: Close | null = null
    let worst: { percent: number; peak: Close; trough: Close } | null = null
    for (const c of closes) {
        if (c.day < from) continue
        if (peak === null || c.close >= peak.close) peak = c
        const percent = (1 - c.close / peak.close) * 100
        if (percent > (worst?.percent ?? 0)) worst = { percent, peak, trough: c }
    }
    return worst
}

/** Wilder's relative strength index over all the closes; null with fewer than `period` + 1. */
export function rsi(closes: Close[], period = 14): number | null {
    if (closes.length <= period) return null
    let gain = 0
    let loss = 0
    for (let i = 1; i < closes.length; i++) {
        const move = closes[i].close - closes[i - 1].close
        const up = Math.max(move, 0)
        const down = Math.max(-move, 0)
        if (i <= period) {
            gain += up / period
            loss += down / period
        } else {
            gain = (gain * (period - 1) + up) / period
            loss = (loss * (period - 1) + down) / period
        }
    }
    if (loss === 0) return gain === 0 ? 50 : 100
    return 100 - 100 / (1 + gain / loss)
}

/** What an RSI reading says about the recent moves. Describes the past only. */
export function rsiWords(value: number): string {
    const v = Math.round(value)
    if (v >= 70) return "Rises have far outweighed falls lately"
    if (v > 55) return "Rises have outweighed falls lately"
    if (v >= 45) return "Rises and falls have been about even lately"
    if (v > 30) return "Falls have outweighed rises lately"
    return "Falls have far outweighed rises lately"
}

/**
 * Volatility over the last 10 rows, scaled to a year, and the middle (median) of every such reading in the stored
 * history to compare it with. Null when the latest window has too few daily returns.
 */
export function tenDayVolatility(spot: SpotRow[], metal: AnalyticsMetal): { now: number; typical: number } | null {
    const series = rollingVolatility(closesOf(spot, metal), { window: 10, minReturns: 8, tradingDays: TRADING_DAYS })
    const now = series.at(-1)?.value
    if (now === undefined || now === null) return null
    const values = series.map((s) => s.value).filter((v): v is number => v !== null).sort((a, b) => a - b)
    const mid = Math.floor(values.length / 2)
    return { now, typical: values.length % 2 ? values[mid] : (values[mid - 1] + values[mid]) / 2 }
}

/** A month only counts when its last close is this late in it, so a half-recorded month is left out. */
const MONTH_END_FROM = 22

export type MonthSeason = { month: number; average: number | null; rose: number; years: number }

/**
 * For each calendar month: the average change from the previous month's last close to that month's, and in how many of
 * the stored years the price rose. The month `today` is in is left out as it is not over.
 */
export function seasonality(closes: Close[], today = isoDay(Date.now())): MonthSeason[] {
    const ends = new Map<string, Close>()
    for (const c of closes) ends.set(c.day.slice(0, 7), c)
    const current = today.slice(0, 7)
    const complete = (key: string) => {
        const end = ends.get(key)
        return end && key !== current && Number(end.day.slice(8)) >= MONTH_END_FROM ? end : null
    }
    const changes: number[][] = Array.from({ length: 12 }, () => [])
    for (const key of ends.keys()) {
        const end = complete(key)
        const before = complete(monthsBefore(`${key}-01`, 1).slice(0, 7))
        if (end && before) changes[Number(key.slice(5)) - 1].push((end.close / before.close - 1) * 100)
    }
    return changes.map((list, month) => ({
        month,
        average: list.length ? list.reduce((a, b) => a + b, 0) / list.length : null,
        rose: list.filter((v) => v > 0).length,
        years: list.length,
    }))
}

/** Fewer shared daily moves than this say too little about how two metals move together. */
const MIN_PAIRS = 20

/**
 * Correlation (−1 to 1) of two metals' daily moves over the last year of rows. A day counts only when both have a close
 * on it and on the row before.
 */
export function correlation(spot: SpotRow[], a: AnalyticsMetal, b: AnalyticsMetal): number | null {
    const x = closesOf(spot, a)
    const y = closesOf(spot, b)
    const last = x.at(-1)?.day
    if (!last) return null
    const from = monthsBefore(last, 12)
    const pairs: [number, number][] = []
    for (let i = 1; i < x.length; i++) {
        const [p, q, r, s] = [x[i - 1].close, x[i].close, y[i - 1].close, y[i].close]
        if (x[i].day > from && p !== null && q !== null && r !== null && s !== null) pairs.push([Math.log(q / p), Math.log(s / r)])
    }
    if (pairs.length < MIN_PAIRS) return null
    const mx = pairs.reduce((t, [v]) => t + v, 0) / pairs.length
    const my = pairs.reduce((t, [, v]) => t + v, 0) / pairs.length
    let xy = 0
    let xx = 0
    let yy = 0
    for (const [u, v] of pairs) {
        xy += (u - mx) * (v - my)
        xx += (u - mx) ** 2
        yy += (v - my) ** 2
    }
    return xx === 0 || yy === 0 ? null : xy / Math.sqrt(xx * yy)
}

export function correlationWords(r: number): string {
    const v = Math.round(r * 100) / 100
    const size = Math.abs(v)
    if (size <= 0.1) return "no clear link"
    const strength = size >= 0.7 ? "closely" : size >= 0.4 ? "often" : "loosely"
    return `${strength} ${v > 0 ? "together" : "in opposite directions"}`
}
