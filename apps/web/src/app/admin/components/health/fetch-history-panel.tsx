import { useState } from "react"
import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { Download } from "lucide-react"
import type { FetchTrigger } from "@goldilocks/shared-types"
import { useHealthApi } from "@/api/health.api"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { downloadTextFile } from "@/lib/download"
import { queryKeys } from "@/lib/query-keys"
import { formatCount, formatDateTime } from "../../lib/format"
import { fetchHistoryCsv, summarizeAttempts } from "../../lib/health"
import { Panel, PanelEmpty, Stat } from "../panel"

const RESULTS = [
    ["all", "All results"],
    ["true", "Succeeded"],
    ["false", "Failed"],
] as const
const TRIGGERS = [
    ["all", "All triggers"],
    ["CRON", "Scheduled"],
    ["REFRESH", "Refresh button"],
    ["RETRY", "Retry"],
    ["LAUNCH_FALLBACK", "Page load"],
] as const
const PERIODS = [
    ["all", "Any time"],
    ["24", "Last 24 hours"],
    ["168", "Last 7 days"],
    ["720", "Last 30 days"],
] as const
const LIMITS = [
    ["50", "Last 50"],
    ["100", "Last 100"],
    ["500", "Last 500"],
] as const

const TRIGGER_LABEL = Object.fromEntries(TRIGGERS) as Record<FetchTrigger, string>

function Filter({ label, value, options, onChange }: { label: string; value: string; options: readonly (readonly [string, string])[]; onChange: (value: string) => void }) {
    return (
        <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} className="border-input bg-background h-8 cursor-pointer rounded-md border px-2 text-sm">
            {options.map(([v, text]) => (
                <option key={v} value={v}>
                    {text}
                </option>
            ))}
        </select>
    )
}

export function FetchHistoryPanel() {
    const api = useHealthApi()
    const [result, setResult] = useState("all")
    const [trigger, setTrigger] = useState("all")
    const [period, setPeriod] = useState("all")
    const [limit, setLimit] = useState("50")

    const history = useQuery({
        queryKey: queryKeys.admin.healthFetches(result, trigger, period, Number(limit)),
        queryFn: () =>
            api.getFetchHistory({
                success: result === "all" ? undefined : (result as "true" | "false"),
                triggeredBy: trigger === "all" ? undefined : (trigger as FetchTrigger),
                from: period === "all" ? undefined : new Date(Date.now() - Number(period) * 60 * 60 * 1000).toISOString(),
                limit: Number(limit),
            }),
        refetchInterval: 60_000,
        refetchIntervalInBackground: false,
        placeholderData: keepPreviousData,
    })

    const rows = history.data?.entries ?? []
    const summary = summarizeAttempts(rows)

    return (
        <Panel
            title="Price-vendor calls"
            description="Stored attempts, newest first. The figures and the CSV cover the rows shown."
            action={
                <Button
                    variant="outline"
                    size="sm"
                    className="cursor-pointer"
                    disabled={rows.length === 0}
                    onClick={() => downloadTextFile(`goldilocks-price-calls-${new Date().toISOString().slice(0, 10)}.csv`, fetchHistoryCsv(rows))}
                >
                    <Download /> CSV
                </Button>
            }
        >
            <div className="flex flex-wrap gap-2">
                <Filter label="Result" value={result} options={RESULTS} onChange={setResult} />
                <Filter label="Trigger" value={trigger} options={TRIGGERS} onChange={setTrigger} />
                <Filter label="Period" value={period} options={PERIODS} onChange={setPeriod} />
                <Filter label="Rows" value={limit} options={LIMITS} onChange={setLimit} />
            </div>

            {history.data ? (
                <>
                    <div className="flex flex-wrap gap-6">
                        <Stat label="Calls shown" value={formatCount(summary.total)} />
                        <Stat label="Success rate" value={summary.successRate === null ? "–" : `${Math.floor(summary.successRate * 100)}%`} tone={summary.failures > 0 ? "warn" : undefined} />
                        <Stat label="Average time" value={summary.avgLatencyMs === null ? "–" : `${formatCount(summary.avgLatencyMs)} ms`} />
                        <Stat label="Slowest" value={summary.maxLatencyMs === null ? "–" : `${formatCount(summary.maxLatencyMs)} ms`} />
                    </div>
                    {rows.length === 0 ? (
                        <PanelEmpty>No calls match these filters.</PanelEmpty>
                    ) : (
                        <div className="max-h-96 overflow-auto rounded-lg border">
                            <table className="w-full min-w-[36rem] text-left text-xs">
                                <thead className="bg-card text-muted-foreground sticky top-0">
                                    <tr className="border-b">
                                        {["Time", "Result", "Trigger", "Duration", "Metals", "Error"].map((h) => (
                                            <th key={h} className="px-3 py-2 font-medium">
                                                {h}
                                            </th>
                                        ))}
                                    </tr>
                                </thead>
                                <tbody className="divide-y">
                                    {rows.map((a) => (
                                        <tr key={a.id}>
                                            <td className="px-3 py-1.5 whitespace-nowrap tabular-nums">{formatDateTime(a.attemptedAt)}</td>
                                            <td className={a.success ? "px-3 py-1.5" : "text-destructive px-3 py-1.5 font-medium"}>{a.success ? "OK" : "Failed"}</td>
                                            <td className="px-3 py-1.5 whitespace-nowrap">{TRIGGER_LABEL[a.triggeredBy]}</td>
                                            <td className="px-3 py-1.5 whitespace-nowrap tabular-nums">{formatCount(a.durationMs)} ms</td>
                                            <td className="px-3 py-1.5 tabular-nums">{a.metalsResolved.length}/4</td>
                                            <td className="max-w-64 truncate px-3 py-1.5" title={a.errorMessage ?? undefined}>
                                                {a.errorMessage ?? ""}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </>
            ) : history.isError ? (
                <PanelEmpty>Couldn&apos;t load the call history.</PanelEmpty>
            ) : (
                <Skeleton className="h-40" />
            )}
        </Panel>
    )
}
