import { useMemo, useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { parseRoadmap } from "@goldilocks/shared-types"
import { useRoadmapApi } from "@/api/roadmap.api"
import { queryKeys } from "@/lib/query-keys"
import { cn } from "@/lib/utils"
import { useIsMobile } from "@/hooks/use-mobile"
import { Skeleton } from "@/components/ui/skeleton"
import { BranchGraph } from "../devl/branch-graph"
import { laneTone } from "../devl/branch-graph-tones"
import { buildHistory } from "../history/history-model"
import { toCommits, type Order } from "../history/to-commits"

const dayLabel = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })

/**
 * The History tab: every finished roadmap task in the order it was built, drawn as a branch graph. Each feature group is a
 * coloured lane; its line skips the tasks of other groups and picks up again at its next task. Dates come from the merged
 * pull requests (history/done-dates.ts) or a `done 2026-11-19` note on the task.
 */
export default function HistoryView() {
    const api = useRoadmapApi()
    const roadmap = useQuery({ queryKey: queryKeys.roadmap, queryFn: api.getRoadmap })
    const isMobile = useIsMobile()
    const [order, setOrder] = useState<Order>("oldest")
    const [only, setOnly] = useState<string[]>([])

    const markdown = roadmap.data?.markdown
    const history = useMemo(() => buildHistory(markdown ? parseRoadmap(markdown) : []), [markdown])
    const groups = useMemo(() => {
        const seen = new Map<string, { key: string; label: string; tone: number; count: number }>()
        for (const item of history.items) {
            const entry = seen.get(item.group.key) ?? { key: item.group.key, label: item.group.label, tone: item.group.tone, count: 0 }
            entry.count += 1 + item.also.length
            seen.set(item.group.key, entry)
        }
        return [...seen.values()]
    }, [history])
    const visible = useMemo(() => (only.length ? history.items.filter((i) => only.includes(i.group.key)) : history.items), [history, only])
    const commits = useMemo(() => toCommits(visible, order), [visible, order])

    if (roadmap.isLoading) return <Skeleton className="h-96 w-full rounded-2xl" />
    if (roadmap.isError) {
        return (
            <p role="alert" className="text-destructive text-sm">
                Could not load the roadmap.
            </p>
        )
    }
    if (!history.items.length) {
        return <p className="text-muted-foreground rounded-2xl border border-dashed px-4 py-8 text-center text-sm">No finished tasks to show yet.</p>
    }

    const doneCount = history.items.reduce((n, i) => n + 1 + i.also.length, 0)
    const first = history.items[0]!.date
    const last = history.items[history.items.length - 1]!.date
    const toggle = (key: string) => setOnly((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]))

    return (
        <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                    <h2 className="text-xl font-semibold tracking-tight">What was built, and when</h2>
                    <p className="text-muted-foreground mt-1 text-sm tabular-nums">
                        {doneCount} finished tasks from {dayLabel(first)} to {dayLabel(last)}, one colour per feature.
                    </p>
                </div>
                <div role="group" aria-label="Order" className="bg-muted flex rounded-lg p-1">
                    {(["oldest", "newest"] as const).map((value) => (
                        <button
                            key={value}
                            type="button"
                            aria-pressed={order === value}
                            onClick={() => setOrder(value)}
                            className={cn(
                                "min-h-9 cursor-pointer rounded-md px-3 text-sm font-medium",
                                order === value ? "bg-background text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground",
                            )}
                        >
                            {value === "oldest" ? "Oldest first" : "Newest first"}
                        </button>
                    ))}
                </div>
            </div>

            <div role="group" aria-label="Show features" className="flex flex-wrap gap-2">
                <button
                    type="button"
                    aria-pressed={only.length === 0}
                    onClick={() => setOnly([])}
                    className={cn(
                        "min-h-9 cursor-pointer rounded-full border px-3 text-sm",
                        only.length === 0 ? "border-foreground font-medium" : "text-muted-foreground hover:text-foreground",
                    )}
                >
                    All
                </button>
                {groups.map((g) => {
                    const on = only.includes(g.key)
                    return (
                        <button
                            key={g.key}
                            type="button"
                            aria-pressed={on}
                            onClick={() => toggle(g.key)}
                            className={cn(
                                "flex min-h-9 cursor-pointer items-center gap-2 rounded-full border px-3 text-sm",
                                on ? "border-foreground font-medium" : "text-muted-foreground hover:text-foreground",
                            )}
                        >
                            <span aria-hidden className={cn("size-2.5 rounded-full", laneTone(g.tone).dot)} />
                            {g.label}
                            <span className="font-mono text-xs tabular-nums">{g.count}</span>
                        </button>
                    )
                })}
            </div>

            <BranchGraph
                commits={commits}
                title="Roadmap history"
                trunk="main"
                trunkFrom={order === "oldest" ? "above" : "below"}
                laneWidth={isMobile ? 8 : 16}
                countLabel="milestones"
                className="max-w-none"
            />

            {history.undated.length > 0 && (
                <div className="rounded-2xl border border-dashed p-4 text-sm">
                    <p className="font-medium">Finished, date not known ({history.undated.length})</p>
                    <ul className="text-muted-foreground mt-2 flex flex-col gap-1">
                        {history.undated.map((u, i) => (
                            <li key={i}>
                                <span className="text-foreground font-mono text-xs">{u.sectionId}</span> {u.text}
                            </li>
                        ))}
                    </ul>
                </div>
            )}

            <p className="text-muted-foreground max-w-prose text-xs">
                Dates are when the pull request that built the task merged into main. Subtasks built in the same PR are folded into their
                parent (hover a row). A task finished later shows here once its line carries a note such as <code>*(done 2026-12-02)*</code>, or
                once it is added to <code>history/done-dates.ts</code>.
            </p>
        </div>
    )
}
