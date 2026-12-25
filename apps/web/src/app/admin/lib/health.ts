import { spotFreshness, toCsv } from "@goldilocks/shared-types"
import type { FetchAttempt, HealthCheckRecord, HealthDependency, HealthSnapshot, MetalFeed, SpotFreshnessState } from "@goldilocks/shared-types"

export const DEPENDENCY_LABEL: Record<HealthDependency, string> = { postgres: "Database", redis: "Redis cache", metalsVendor: "Price vendor" }

export const METAL_LABEL: Record<MetalFeed["metal"], string> = { GOLD: "Gold", SILVER: "Silver", PLATINUM: "Platinum", PALLADIUM: "Palladium" }

export function metalState(feed: MetalFeed, now: Date): SpotFreshnessState {
    return spotFreshness({ snapshotAt: feed.priceAt, lastFetchAt: feed.receivedAt, now }).state
}

export type OverallLevel = "good" | "degraded" | "failed"

/** The banner: the worst thing wins, and every reason for it is listed. */
export function overallHealth(snapshot: HealthSnapshot, now: Date): { level: OverallLevel; reasons: string[] } {
    const failed: string[] = []
    const degraded: string[] = []

    for (const { dependency, status, detail } of snapshot.dependencies) {
        const line = `${DEPENDENCY_LABEL[dependency]}: ${detail.toLowerCase()}`
        // Redis is a cache: the app keeps working without it.
        if (status === "down") (dependency === "redis" ? degraded : failed).push(line)
        else if (status === "degraded") degraded.push(line)
    }

    if (!snapshot.priceCronRunning) degraded.push("The price refresh is paused")

    if (snapshot.metals === null) degraded.push("Stored prices could not be read")
    else {
        for (const feed of snapshot.metals) {
            const state = metalState(feed, now)
            const name = METAL_LABEL[feed.metal]
            if (state === "unknown") failed.push(`${name}: no stored price`)
            else if (state === "stale") (snapshot.priceCronRunning ? failed : degraded).push(`${name}: price is out of date`)
            else if (state === "late") degraded.push(`${name}: the last update was missed`)
        }
    }

    const level = failed.length > 0 ? "failed" : degraded.length > 0 ? "degraded" : "good"
    return { level, reasons: [...failed, ...degraded] }
}

export function summarizeAttempts(attempts: FetchAttempt[]) {
    const total = attempts.length
    const failures = attempts.filter((a) => !a.success).length
    return {
        total,
        failures,
        /** Null when there is nothing to judge. */
        successRate: total === 0 ? null : (total - failures) / total,
        avgLatencyMs: total === 0 ? null : Math.round(attempts.reduce((sum, a) => sum + a.durationMs, 0) / total),
        maxLatencyMs: total === 0 ? null : Math.max(...attempts.map((a) => a.durationMs)),
    }
}

/** Share of stored checks that found the dependency up, ignoring checks with nothing to judge from. */
export function upShare(checks: HealthCheckRecord[], dependency: HealthDependency): { share: number; checks: number } | null {
    const judged = checks.filter((c) => c.dependency === dependency && c.status !== "unknown")
    if (judged.length === 0) return null
    return { share: judged.filter((c) => c.status === "up").length / judged.length, checks: judged.length }
}

export const fetchHistoryCsv = (attempts: FetchAttempt[]) =>
    toCsv(
        ["Time (UTC)", "Result", "Trigger", "Duration (ms)", "Metals returned", "Error"],
        attempts.map((a) => [a.attemptedAt, a.success ? "OK" : "Failed", a.triggeredBy, a.durationMs, a.metalsResolved.join(" "), a.errorMessage ?? ""]),
    )
