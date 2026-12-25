import { describe, expect, it } from "vitest"
import type { FetchAttempt, HealthCheckRecord, HealthSnapshot, MetalFeed } from "@goldilocks/shared-types"
import { fetchHistoryCsv, overallHealth, summarizeAttempts, upShare } from "./health"

// A Wednesday, so the spot market is open.
const NOW = new Date("2026-12-09T12:00:00.000Z")
const ago = (minutes: number) => new Date(NOW.getTime() - minutes * 60_000).toISOString()

const feed = (minutes: number | null): MetalFeed => ({
    metal: "GOLD",
    priceAt: minutes === null ? null : ago(minutes),
    receivedAt: minutes === null ? null : ago(minutes),
    source: "metalpriceapi",
    failures24h: 0,
})

const snapshot = (over: Partial<HealthSnapshot> = {}): HealthSnapshot => ({
    checkedAt: NOW.toISOString(),
    commitSha: null,
    startedAt: ago(60),
    uptimeSeconds: 3600,
    priceCronRunning: true,
    vendorLastAttemptAt: null,
    vendorLastSuccessAt: null,
    dependencies: [],
    priceQuota: null,
    metals: [feed(2)],
    ...over,
})

const attempt = (success: boolean, durationMs: number, errorMessage: string | null = null): FetchAttempt => ({
    id: "1",
    attemptedAt: NOW.toISOString(),
    durationMs,
    success,
    errorMessage,
    metalsResolved: success ? ["GOLD", "SILVER"] : [],
    triggeredBy: "CRON",
})

describe("overallHealth", () => {
    it("is good with fresh prices and nothing down", () => {
        expect(overallHealth(snapshot(), NOW)).toEqual({ level: "good", reasons: [] })
    })

    it("fails when the database is down but only degrades without Redis", () => {
        const down = (dependency: "postgres" | "redis") => snapshot({ dependencies: [{ dependency, status: "down", latencyMs: null, detail: "Not answering" }] })
        expect(overallHealth(down("postgres"), NOW).level).toBe("failed")
        expect(overallHealth(down("redis"), NOW).level).toBe("degraded")
    })

    it("fails on an old price while refreshing, and degrades while paused", () => {
        expect(overallHealth(snapshot({ metals: [feed(40)] }), NOW).level).toBe("failed")
        const paused = overallHealth(snapshot({ metals: [feed(40)], priceCronRunning: false }), NOW)
        expect(paused.level).toBe("degraded")
        expect(paused.reasons).toContain("The price refresh is paused")
    })

    it("fails for a metal with no stored price", () => {
        expect(overallHealth(snapshot({ metals: [feed(null)] }), NOW).level).toBe("failed")
    })
})

describe("fetch history helpers", () => {
    it("summarizes success rate and latency", () => {
        expect(summarizeAttempts([attempt(true, 100), attempt(false, 300)])).toEqual({ total: 2, failures: 1, successRate: 0.5, avgLatencyMs: 200, maxLatencyMs: 300 })
        expect(summarizeAttempts([]).successRate).toBeNull()
    })

    it("writes CSV that keeps commas and formulas harmless", () => {
        const lines = fetchHistoryCsv([attempt(false, 5, "=cmd, broke")]).split("\r\n")
        expect(lines).toHaveLength(2)
        expect(lines[1]).toContain('"\'=cmd, broke"')
    })

    it("leaves unknown checks out of the up share", () => {
        const check = (status: HealthCheckRecord["status"]): HealthCheckRecord => ({ id: "1", checkedAt: NOW.toISOString(), dependency: "redis", status, latencyMs: null, detail: "" })
        expect(upShare([check("up"), check("down"), check("unknown")], "redis")).toEqual({ share: 0.5, checks: 2 })
        expect(upShare([], "redis")).toBeNull()
    })
})
