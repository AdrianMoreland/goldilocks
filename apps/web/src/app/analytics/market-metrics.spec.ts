import { describe, expect, it } from "vitest"
import { average, chargedVsList, chartSeries, latest, percentChange, percentileText, percentileOfLatest, thinForChart, premiumByCategory, ratioSeries, rollingVolatility, stdDev, weekStart, weeklyAverage } from "./market-metrics"

const row = (day: string, GOLD: number | null, SILVER: number | null = null, PLATINUM: number | null = null, PALLADIUM: number | null = null) => ({ day, GOLD, SILVER, PLATINUM, PALLADIUM })

describe("ratioSeries", () => {
    it("divides numerator by denominator per day", () => {
        const r = ratioSeries([row("2026-01-02", 2000, 25), row("2026-01-01", 1900, 20)], { num: "GOLD", den: "SILVER" })
        expect(r).toEqual([{ day: "2026-01-01", value: 95 }, { day: "2026-01-02", value: 80 }])
    })
    it("is null when a close is missing or zero, never carried forward", () => {
        const r = ratioSeries([row("2026-01-01", 2000, 25), row("2026-01-02", 2000, null), row("2026-01-03", null, 25), row("2026-01-04", 2000, 0)], { num: "GOLD", den: "SILVER" })
        expect(r.map((x) => x.value)).toEqual([80, null, null, null])
    })
    it("works for the other pairs", () => {
        expect(ratioSeries([row("2026-01-01", null, null, 1000, 2000)], { num: "PLATINUM", den: "PALLADIUM" })[0].value).toBe(0.5)
    })
})

describe("average and latest", () => {
    it("ignores nulls", () => {
        expect(average([1, null, 3])).toBe(2)
        expect(average([null])).toBeNull()
    })
    it("latest skips trailing gaps", () => {
        expect(latest([{ value: 1 }, { value: 2 }, { value: null }])).toEqual({ value: 2 })
        expect(latest([{ value: null }])).toBeNull()
    })
})

describe("rollingVolatility", () => {
    const flat = Array.from({ length: 15 }, (_, i) => ({ day: `2026-01-${String(i + 1).padStart(2, "0")}`, close: 100 }))
    it("is zero for a flat price and null until enough returns exist", () => {
        const v = rollingVolatility(flat, { minReturns: 10 })
        expect(v[9].value).toBeNull() // 9 returns
        expect(v[10].value).toBe(0)
    })
    it("matches the annualised sample standard deviation of log returns", () => {
        const closes = [100, 101, 99, 102, 100].map((close, i) => ({ day: `2026-01-0${i + 1}`, close }))
        const rets = [Math.log(101 / 100), Math.log(99 / 101), Math.log(102 / 99), Math.log(100 / 102)]
        const expected = stdDev(rets)! * Math.sqrt(252) * 100
        expect(rollingVolatility(closes, { minReturns: 4 })[4].value).toBeCloseTo(expected, 10)
    })
    it("uses only the last `window` rows", () => {
        const wild = [100, 150, 100, 150, 100, 100, 100, 100, 100].map((close, i) => ({ day: `2026-01-0${i + 1}`, close }))
        expect(rollingVolatility(wild, { window: 4, minReturns: 3 })[8].value).toBe(0)
    })
    it("drops returns across a gap instead of bridging it", () => {
        const g = [100, 100, null, 200, 200, 200].map((close, i) => ({ day: `2026-01-0${i + 1}`, close }))
        // returns: null, 0, null, null, 0, 0 -> the 100 -> 200 jump is never counted
        expect(rollingVolatility(g, { minReturns: 3 })[5].value).toBe(0)
    })
    it("is null when too few valid returns", () => {
        expect(rollingVolatility([{ day: "2026-01-01", close: 100 }], { minReturns: 2 })[0].value).toBeNull()
    })
})

describe("weeklyAverage", () => {
    it("keys by Monday and averages the days present", () => {
        expect(weekStart("2026-01-04")).toBe("2025-12-29") // a Sunday
        const w = weeklyAverage([
            { day: "2026-01-05", value: 1 },
            { day: "2026-01-07", value: 3 },
            { day: "2026-01-08", value: null },
            { day: "2026-01-13", value: 10 },
        ])
        expect(w).toEqual([{ week: "2026-01-05", value: 2 }, { week: "2026-01-12", value: 10 }])
    })
    it("returns nothing for no data", () => {
        expect(weeklyAverage([])).toEqual([])
    })
})

describe("premiumByCategory", () => {
    it("averages per metal and category and groups missing categories", () => {
        const p = (metal: "GOLD" | "SILVER", category: string | null, premium: number) => ({ productId: 1, name: "x", metal, category, premium, buyback: 0 })
        const out = premiumByCategory([p("GOLD", "Coins", 0.04), p("GOLD", "Coins", 0.06), p("GOLD", null, 0.1), p("SILVER", "Coins", 0.2)])
        expect(out).toContainEqual({ metal: "GOLD", category: "Coins", premium: 0.05, products: 2 })
        expect(out).toContainEqual({ metal: "GOLD", category: "Other", premium: 0.1, products: 1 })
        expect(out).toHaveLength(3)
    })
})

describe("chargedVsList", () => {
    const charged = [{ week: "2026-01-05", median: 0.04 }, { week: "2026-01-12", median: 0.05 }]
    it("shows only charged when list has fewer than two weeks", () => {
        const r = chargedVsList(charged, [{ day: "2026-01-06", premium: 0.03 }])
        expect(r.hasList).toBe(false)
        expect(r.rows).toEqual([{ week: "2026-01-05", charged: 4, list: null }, { week: "2026-01-12", charged: 5, list: null }])
    })
    it("joins list and charged by week, leaving gaps null", () => {
        const r = chargedVsList(charged, [
            { day: "2026-01-06", premium: 0.02 },
            { day: "2026-01-07", premium: 0.04 },
            { day: "2026-01-20", premium: 0.05 },
        ])
        expect(r.hasList).toBe(true)
        expect(r.rows.map((x) => x.week)).toEqual(["2026-01-05", "2026-01-12", "2026-01-19"])
        expect(r.rows[0].list).toBeCloseTo(3)
        expect(r.rows[1].list).toBeNull()
        expect(r.rows[2]).toEqual({ week: "2026-01-19", charged: null, list: 5 })
    })
})

describe("percentileOfLatest", () => {
    it("is the share of the other days that the latest value is higher than, gaps ignored", () => {
        expect(percentileOfLatest([{ value: 1 }, { value: null }, { value: 3 }, { value: 9 }, { value: 4 }])).toBeCloseTo(66.67, 1)
        expect(percentileOfLatest([{ value: 5 }, { value: 5 }])).toBe(0)
        expect(percentileOfLatest([{ value: 2 }, { value: null }])).toBeNull()
    })
})

describe("percentChange", () => {
    it("measures each metal from its own first close and keeps gaps", () => {
        const row = (day: string, GOLD: number | null, SILVER: number | null) => ({ day, GOLD, SILVER, PLATINUM: null, PALLADIUM: null })
        const out = percentChange([row("2026-01-02", 110, 20), row("2026-01-01", 100, null), row("2026-01-03", null, 30)], ["GOLD", "SILVER"])
        expect(out.rows.map((r) => [r.day, r.GOLD === null ? null : Math.round(r.GOLD!), r.SILVER])).toEqual([
            ["2026-01-01", 0, null],
            ["2026-01-02", 10, 0],
            ["2026-01-03", null, 50],
        ])
        expect(out.since).toEqual({ GOLD: "2026-01-01", SILVER: "2026-01-02" })
        expect(out.last.SILVER).toBe(50)
    })
})

describe("thinForChart", () => {
    it("leaves short series alone and keeps the last row of long ones", () => {
        expect(thinForChart([1, 2, 3], 5)).toEqual([1, 2, 3])
        const out = thinForChart(Array.from({ length: 1001 }, (_, i) => i), 100)
        expect(out.length).toBeLessThanOrEqual(100)
        expect(out.at(-1)).toBe(1000)
    })
})

describe("percentileText", () => {
    it("rounds down and never claims all or none when it is not", () => {
        expect(percentileText(99.8)).toBe("99%")
        expect(percentileText(100)).toBe("100%")
        expect(percentileText(0.4)).toBe("less than 1%")
        expect(percentileText(0)).toBe("0%")
        expect(percentileText(percentileOfLatest([...Array.from({ length: 57 }, () => ({ value: 1 })), ...Array.from({ length: 43 }, () => ({ value: 3 })), { value: 2 }])!)).toBe("57%")
    })
})

describe("chartSeries", () => {
    // A spike on a day the thinning drops.
    const rows = Array.from({ length: 100 }, (_, i) => ({ date: `d${String(i).padStart(3, "0")}`, gold: i === 50 ? 500 : 100 }))

    it("takes averages and extremes from every row, and thins only what is drawn", () => {
        const out = chartSeries(rows, ["gold"] as const, false, 10)
        expect(out.drawn.length).toBeLessThanOrEqual(11)
        expect(out.drawn.some((r) => r.gold === 500)).toBe(false)
        expect(out.averages.gold).toBeCloseTo(104)
        expect(out.extremes.gold).toEqual({ min: 100, max: 500 })
    })

    it("measures each metal in percent from its own first close", () => {
        const out = chartSeries<"gold" | "silver">([{ date: "a", gold: 100 }, { date: "b", gold: 150, silver: 20 }, { date: "c", silver: 30 }], ["gold", "silver"], true)
        expect(out.drawn).toEqual([{ date: "a", gold: 0 }, { date: "b", gold: 50, silver: 0 }, { date: "c", silver: 50 }])
        expect(out.averages).toEqual({ gold: 25, silver: 25 })
    })
})
