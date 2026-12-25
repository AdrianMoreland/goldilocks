import { describe, expect, it } from "vitest"
import {
    biggestFall, changeSince, closeDates, correlation, correlationWords, daysBefore, drawdownSeries, highSince, monthsBefore, movingAverage, recordedCloses, rsi, rsiWords,
    seasonality, tenDayVolatility, yearHigh,
} from "./market-measures"

const row = (day: string, GOLD: number | null, SILVER: number | null = null) => ({ day, GOLD, SILVER, PLATINUM: null, PALLADIUM: null })
const days = (values: number[], start = "2026-01-01") => values.map((close, i) => ({ day: daysBefore(start, -i), close }))

describe("recordedCloses", () => {
    it("sorts by date and skips days without a close", () => {
        expect(recordedCloses([row("2026-01-02", 20), row("2026-01-01", 10), row("2026-01-03", null)], "GOLD")).toEqual([
            { day: "2026-01-01", close: 10 },
            { day: "2026-01-02", close: 20 },
        ])
    })
})

describe("periods", () => {
    it("clamps to the end of a shorter month", () => {
        expect(monthsBefore("2026-03-31", 1)).toBe("2026-02-28")
        expect(monthsBefore("2024-02-29", 12)).toBe("2023-02-28")
        expect(monthsBefore("2026-01-15", 1)).toBe("2025-12-15")
    })
    it("measures from the last close on or before the start", () => {
        const closes = [{ day: "2026-01-02", close: 100 }, { day: "2026-01-09", close: 105 }, { day: "2026-01-16", close: 110 }]
        expect(changeSince(closes, "2026-01-05")).toBeCloseTo(10)
        expect(changeSince(closes, "2026-01-09")).toBeCloseTo((110 / 105 - 1) * 100)
    })
    it("is null before the history starts or across a long gap", () => {
        const closes = [{ day: "2025-01-02", close: 100 }, { day: "2026-01-16", close: 110 }]
        expect(changeSince(closes, "2024-12-01")).toBeNull()
        expect(changeSince(closes, "2025-06-01")).toBeNull()
    })
})

describe("highs and averages", () => {
    it("says how far the last close is below the highest", () => {
        expect(highSince(days([50, 100, 80]))).toEqual({ day: "2026-01-02", close: 100, below: expect.closeTo(20) })
    })
    it("needs a year of history for the 52-week high, and ignores older highs", () => {
        expect(yearHigh(days([100, 90]))).toBeNull()
        const closes = [{ day: "2024-01-01", close: 500 }, { day: "2025-01-10", close: 100 }, { day: "2025-06-01", close: 200 }, { day: "2026-01-15", close: 150 }]
        expect(yearHigh(closes)).toMatchObject({ close: 200, below: expect.closeTo(25) })
    })
    it("averages the last n closes only", () => {
        expect(movingAverage(days([1000, 10, 20]), 2)).toEqual({ average: 15, diff: expect.closeTo(100 / 3) })
        expect(movingAverage(days([10, 20]), 3)).toBeNull()
    })
})

describe("drawdown", () => {
    const closes = days([100, 120, 90, 110, 130, 117])
    it("measures each day against the running high", () => {
        expect(drawdownSeries(closes).map((d) => Math.round(d.value))).toEqual([0, 0, -25, -8, 0, -10])
    })
    it("finds the biggest fall with its dates", () => {
        expect(biggestFall(closes)).toMatchObject({ percent: expect.closeTo(25), peak: { close: 120 }, trough: { close: 90 } })
        expect(biggestFall(closes, "2026-01-05")).toMatchObject({ percent: expect.closeTo(10), peak: { close: 130 } })
        expect(biggestFall(days([1, 2, 3]))).toBeNull()
    })
})

describe("rsi", () => {
    const zigzag = days(Array.from({ length: 15 }, (_, i) => (i % 2 ? 11 : 10)))
    it("is 100 for only rises, 0 for only falls and 50 for equal ones", () => {
        expect(rsi(days(Array.from({ length: 20 }, (_, i) => 100 + i)))).toBe(100)
        expect(rsi(days(Array.from({ length: 20 }, (_, i) => 100 - i)))).toBe(0)
        expect(rsi(zigzag)).toBeCloseTo(50)
        expect(rsi(days(Array(15).fill(5)))).toBe(50)
    })
    it("smooths later moves in and needs more than 14 closes", () => {
        expect(rsi([...zigzag, { day: "2026-01-16", close: 11 }])).toBeCloseTo(100 - 100 / (1 + (0.5 * 13 + 1) / (0.5 * 13)))
        expect(rsi(zigzag.slice(1))).toBeNull()
    })
    it("puts readings in words without advice", () => {
        expect([80, 60, 50, 40, 20].map(rsiWords)).toEqual([
            "Rises have far outweighed falls lately",
            "Rises have outweighed falls lately",
            "Rises and falls have been about even lately",
            "Falls have outweighed rises lately",
            "Falls have far outweighed rises lately",
        ])
    })
})

describe("tenDayVolatility", () => {
    it("is zero for a steady rate of rise and null with too few returns", () => {
        const spot = days(Array.from({ length: 30 }, (_, i) => 100 * 1.01 ** i)).map((c) => row(c.day, c.close))
        expect(tenDayVolatility(spot, "GOLD")?.now).toBeCloseTo(0)
        expect(tenDayVolatility(spot.slice(0, 5), "GOLD")).toBeNull()
        expect(tenDayVolatility(spot, "SILVER")).toBeNull()
    })
})

describe("seasonality", () => {
    it("averages month-end to month-end changes and leaves the unfinished month out", () => {
        const closes = [
            { day: "2024-12-31", close: 100 }, { day: "2025-01-31", close: 110 },
            { day: "2025-12-31", close: 200 }, { day: "2026-01-30", close: 180 },
            { day: "2026-02-10", close: 500 },
        ]
        const s = seasonality(closes, "2026-02-11")
        expect(s[0]).toMatchObject({ years: 2, rose: 1 })
        expect(s[0].average).toBeCloseTo(0)
        expect(s[1]).toEqual({ month: 1, average: null, rose: 0, years: 0 })
    })
    it("ignores a month recorded only at its start", () => {
        const s = seasonality([{ day: "2025-12-31", close: 100 }, { day: "2026-01-05", close: 90 }, { day: "2026-02-27", close: 95 }, { day: "2026-03-02", close: 95 }], "2026-03-03")
        expect(s.every((m) => m.years === 0)).toBe(true)
    })
})

describe("seasonality at the turn of a month", () => {
    const closes = [{ day: "2025-11-28", close: 100 }, { day: "2025-12-31", close: 110 }]
    it("counts the month just ended, not the one still running", () => {
        expect(seasonality(closes, "2026-01-01")[11]).toMatchObject({ years: 1, rose: 1 })
        expect(seasonality(closes, "2025-12-31")[11].years).toBe(0)
    })
})

describe("closeDates", () => {
    it("names the series that stop before the latest close", () => {
        const gold = { metal: "GOLD", closes: days([1, 2, 3]) }
        const palladium = { metal: "PALLADIUM", closes: days([1, 2]) }
        expect(closeDates([palladium, gold])).toMatchObject({ latest: "2026-01-03", behind: [{ metal: "PALLADIUM", last: "2026-01-02" }] })
        expect(closeDates([gold]).behind).toEqual([])
    })
})

describe("correlation", () => {
    const gold = Array.from({ length: 30 }, (_, i) => 100 + ((i * 7) % 11))
    it("is 1 for metals moving in step and -1 for opposite moves", () => {
        const spot = days(gold).map((c) => row(c.day, c.close, c.close * 2))
        expect(correlation(spot, "GOLD", "SILVER")).toBeCloseTo(1)
        const opposite = days(gold).map((c) => row(c.day, c.close, 10000 / c.close))
        expect(correlation(opposite, "GOLD", "SILVER")).toBeCloseTo(-1)
    })
    it("needs 20 shared daily moves", () => {
        const spot = days(gold.slice(0, 20)).map((c) => row(c.day, c.close, c.close))
        expect(correlation(spot, "GOLD", "SILVER")).toBeNull()
    })
    it("describes the figure", () => {
        expect([0.9, 0.5, 0.11, 0.1].map(correlationWords)).toEqual(["closely together", "often together", "loosely together", "no clear link"])
        expect([-0.9, -0.5, -0.11, -0.1].map(correlationWords)).toEqual(["closely in opposite directions", "often in opposite directions", "loosely in opposite directions", "no clear link"])
    })
})
