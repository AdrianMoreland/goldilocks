import { useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { AlertTriangle, CheckCircle2, Download, RotateCw, XCircle } from "lucide-react"
import type { HealthCheckStatus, HealthSnapshot, SpotFreshnessState } from "@goldilocks/shared-types"
import { useHealthApi } from "@/api/health.api"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { downloadTextFile } from "@/lib/download"
import { queryKeys } from "@/lib/query-keys"
import { cn } from "@/lib/utils"
import { formatCount, formatDateTime, formatUptime } from "../../lib/format"
import { DEPENDENCY_LABEL, METAL_LABEL, metalState, overallHealth, upShare, type OverallLevel } from "../../lib/health"
import { Panel, PanelEmpty, Stat } from "../panel"
import { FetchHistoryPanel } from "./fetch-history-panel"

const BANNER: Record<OverallLevel, { title: string; icon: typeof CheckCircle2; className: string }> = {
    good: { title: "Good", icon: CheckCircle2, className: "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400" },
    degraded: { title: "Degraded", icon: AlertTriangle, className: "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400" },
    failed: { title: "Failed", icon: XCircle, className: "border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-400" },
}

const DOT: Record<HealthCheckStatus, string> = { up: "bg-emerald-500", degraded: "bg-amber-500", down: "bg-red-500", unknown: "bg-muted-foreground" }
const STATUS_WORD: Record<HealthCheckStatus, string> = { up: "Healthy", degraded: "Degraded", down: "Down", unknown: "Unknown" }
const METAL_WORD: Record<SpotFreshnessState, string> = { fresh: "Fresh", late: "Late", stale: "Out of date", closed: "Market closed", unknown: "No price" }
const METAL_DOT: Record<SpotFreshnessState, string> = { fresh: "bg-emerald-500", late: "bg-amber-500", stale: "bg-red-500", closed: "bg-muted-foreground", unknown: "bg-red-500" }

/** "3h 4m ago", or "never". */
const since = (iso: string | null, now: Date) => (iso ? `${formatUptime(Math.max(0, (now.getTime() - new Date(iso).getTime()) / 1000))} ago` : "never")

/** Admin · Health (O-03): what is up right now, the price-vendor calls behind it, and how the server is set up. Read-only. */
export function HealthTab() {
    const api = useHealthApi()
    const snapshot = useQuery({ queryKey: queryKeys.admin.health, queryFn: api.getSnapshot, refetchInterval: 60_000, refetchIntervalInBackground: false })

    // One column: Panel is full height, which only stays its own size in a column with no set height.
    return (
        <div className="flex min-w-0 flex-col gap-4">
            {snapshot.data ? (
                <LiveStatus snapshot={snapshot.data} now={new Date(snapshot.dataUpdatedAt)} stale={snapshot.isError} />
            ) : snapshot.isError ? (
                <LoadError title="Live status" onRetry={() => void snapshot.refetch()} />
            ) : (
                <Skeleton className="h-64 rounded-xl" />
            )}
            <FetchHistoryPanel />
            <SettingsPanel />
        </div>
    )
}

function LoadError({ title, onRetry }: { title: string; onRetry: () => void }) {
    return (
        <Panel title={title}>
            <div className="flex flex-wrap items-center gap-3 text-sm">
                <AlertTriangle className="text-destructive size-4 shrink-0" />
                <span>Couldn&apos;t load this. The API may be down.</span>
                <Button variant="outline" size="sm" className="ml-auto cursor-pointer" onClick={onRetry}>
                    Try again
                </Button>
            </div>
        </Panel>
    )
}

function LiveStatus({ snapshot, now, stale }: { snapshot: HealthSnapshot; now: Date; stale: boolean }) {
    const api = useHealthApi()
    const checks = useQuery({
        queryKey: queryKeys.admin.healthChecks,
        queryFn: () => api.getChecks(new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()),
        refetchInterval: 15 * 60_000,
    })
    const { level, reasons } = overallHealth(snapshot, now)
    const { title, icon: Icon, className } = BANNER[level]
    const quota = snapshot.priceQuota

    return (
        <>
            <div role="status" className={cn("flex items-start gap-3 rounded-xl border p-4", className)}>
                <Icon className="mt-0.5 size-5 shrink-0" />
                <div className="min-w-0 text-sm">
                    <p className="font-semibold">Overall: {title}</p>
                    {reasons.length > 0 && <p className="mt-0.5">{reasons.join(" · ")}</p>}
                    <p className="text-muted-foreground mt-0.5 text-xs">
                        {stale ? "Could not refresh. " : ""}Checked {formatDateTime(snapshot.checkedAt)}
                    </p>
                </div>
            </div>

            <Panel
                title="Live price feed"
                description={`Price refresh ${snapshot.priceCronRunning ? "running" : "paused"} · last vendor call ${since(snapshot.vendorLastAttemptAt, now)} · last success ${since(snapshot.vendorLastSuccessAt, now)}`}
            >
                {snapshot.metals === null ? (
                    <PanelEmpty>Stored prices could not be read.</PanelEmpty>
                ) : (
                    <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                        {snapshot.metals.map((feed) => {
                            const state = metalState(feed, now)
                            return (
                                <li key={feed.metal} className="rounded-lg border p-3 text-sm">
                                    <p className="flex items-center justify-between gap-2 font-medium">
                                        {METAL_LABEL[feed.metal]}
                                        <span className="flex items-center gap-1.5 text-xs font-normal">
                                            <span className={cn("size-2 rounded-full", METAL_DOT[state])} />
                                            {METAL_WORD[state]}
                                        </span>
                                    </p>
                                    <dl className="text-muted-foreground mt-2 space-y-0.5 text-xs">
                                        <div>Price from {since(feed.priceAt, now)}</div>
                                        <div>Received {since(feed.receivedAt, now)}</div>
                                        <div>Source: {feed.source ?? "none"}</div>
                                        <div className={cn(feed.failures24h > 0 && "text-destructive")}>Failed calls, 24 h: {formatCount(feed.failures24h)}</div>
                                    </dl>
                                </li>
                            )
                        })}
                    </ul>
                )}
            </Panel>

            <Panel title="Dependencies" description={`Up ${formatUptime(snapshot.uptimeSeconds)} since ${formatDateTime(snapshot.startedAt)} · commit ${snapshot.commitSha?.slice(0, 7) ?? "unknown"}`}>
                <ul className="divide-y text-sm">
                    {snapshot.dependencies.map((d) => {
                        const day = checks.data ? upShare(checks.data.entries, d.dependency) : null
                        return (
                            <li key={d.dependency} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
                                <span className={cn("size-2 shrink-0 rounded-full", DOT[d.status])} />
                                <b className="font-medium">{DEPENDENCY_LABEL[d.dependency]}</b>
                                <span>{STATUS_WORD[d.status]}</span>
                                <span className="text-muted-foreground min-w-0 text-xs">
                                    {d.detail}
                                    {d.latencyMs !== null && ` · ${formatCount(d.latencyMs)} ms`}
                                </span>
                                <span className="text-muted-foreground ml-auto text-xs tabular-nums">
                                    {day ? `Up in ${Math.floor(day.share * 100)}% of ${formatCount(day.checks)} ${day.checks === 1 ? "check" : "checks"}, 24 h` : checks.isError ? "History unavailable" : "No history yet"}
                                </span>
                            </li>
                        )
                    })}
                </ul>
                <div className="flex flex-wrap gap-6">
                    {quota ? (
                        <>
                            <Stat label="Vendor calls this month" value={formatCount(quota.used)} tone={quota.limit !== null && quota.used >= quota.limit ? "bad" : quota.limit !== null && quota.used >= quota.limit * 0.8 ? "warn" : undefined} />
                            <Stat label="Plan limit" value={quota.limit === null ? "Not set" : formatCount(quota.limit)} />
                        </>
                    ) : (
                        <Stat label="Vendor calls this month" value="Unavailable" />
                    )}
                </div>
            </Panel>
        </>
    )
}

function SettingsPanel() {
    const api = useHealthApi()
    const settings = useQuery({ queryKey: queryKeys.admin.healthSettings, queryFn: api.getSettings })
    const [downloading, setDownloading] = useState(false)

    const download = async () => {
        setDownloading(true)
        try {
            const data = await api.getDiagnostics()
            downloadTextFile(`goldilocks-diagnostics-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(data, null, 2), "application/json")
        } catch {
            // The API client has already shown the error.
        } finally {
            setDownloading(false)
        }
    }

    return (
        <Panel
            title="Server settings"
            description="Read-only. Secret values never leave the server."
            action={
                <Button variant="outline" size="sm" className="cursor-pointer" disabled={downloading} onClick={() => void download()}>
                    {downloading ? <RotateCw className="animate-spin" /> : <Download />} Diagnostics
                </Button>
            }
        >
            {settings.data ? (
                <ul className="grid gap-x-6 text-xs lg:grid-cols-2">
                    {settings.data.settings.map((s) => (
                        <li key={s.name} className="flex items-baseline justify-between gap-3 border-b py-1.5">
                            <code className="min-w-0 break-all">{s.name}</code>
                            <span className={cn("min-w-0 text-right break-all", !s.set && "text-muted-foreground")}>
                                {!s.set ? "Not set" : s.secret ? "Set (hidden)" : s.value}
                            </span>
                        </li>
                    ))}
                </ul>
            ) : settings.isError ? (
                <PanelEmpty>Couldn&apos;t load the settings.</PanelEmpty>
            ) : (
                <Skeleton className="h-40" />
            )}
        </Panel>
    )
}
