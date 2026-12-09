import { useState } from "react"
import { useQuery } from "@tanstack/react-query"
import type { AiUnansweredReport, AiUnansweredStatus } from "@goldilocks/shared-types"
import { useAiApi } from "@/api/ai.api"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { useAuth } from "@/contexts/auth-context"

const PAGE_SIZE = 20
const STATUS_LABEL: Record<AiUnansweredStatus, string> = { refused: "Refused", uncited: "Uncited" }
const MODE_LABEL = { procedures: "Procedures", email: "Email reply", whatsapp: "WhatsApp reply" } as const
const FILTERS: { value: AiUnansweredStatus | "all"; label: string }[] = [
    { value: "all", label: "Both" },
    { value: "refused", label: "Refused" },
    { value: "uncited", label: "Uncited" },
]

const dateTime = (iso: string) =>
    new Intl.DateTimeFormat("en-IE", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Dublin" }).format(new Date(iso))

/** Admin report: questions the assistant refused or could not cite, so the SOPs can be filled in where they are thin. */
export function UnansweredReport() {
    const ai = useAiApi()
    const { user } = useAuth()
    const [filter, setFilter] = useState<AiUnansweredStatus | "all">("all")
    const [page, setPage] = useState(1)
    const status = filter === "all" ? undefined : filter
    const query = useQuery({
        queryKey: ["ai", "unanswered", user?.id ?? "", filter, page],
        queryFn: () => ai.getUnanswered({ status, page, pageSize: PAGE_SIZE }),
        staleTime: 60_000,
    })
    return (
        <UnansweredReportView
            report={query.data}
            loading={query.isPending}
            failed={query.isError}
            filter={filter}
            onFilter={(next) => {
                setFilter(next)
                setPage(1)
            }}
            onPage={setPage}
            onRetry={() => void query.refetch()}
        />
    )
}

export function UnansweredReportView({
    report,
    loading,
    failed,
    filter,
    onFilter,
    onPage,
    onRetry,
}: {
    report: AiUnansweredReport | undefined
    loading: boolean
    failed: boolean
    filter: AiUnansweredStatus | "all"
    onFilter: (next: AiUnansweredStatus | "all") => void
    onPage: (page: number) => void
    onRetry: () => void
}) {
    return (
        <div className="space-y-4">
            <p className="text-muted-foreground text-sm">
                Questions the assistant refused (the SOPs do not cover them) or answered without a citation. Email and WhatsApp requests show the mode and length only, never the message.
            </p>
            {loading ? (
                <Skeleton className="h-64 w-full" />
            ) : failed || !report ? (
                <div role="alert" className="flex items-center gap-3 rounded-lg border px-3 py-2 text-sm">
                    Could not load the report.
                    <Button type="button" variant="outline" size="sm" onClick={onRetry}>
                        Try again
                    </Button>
                </div>
            ) : (
                <>
                    <WeeklyCounts weeks={report.weeks} />
                    <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Status">
                        {FILTERS.map((f) => (
                            <Button key={f.value} type="button" size="sm" variant={filter === f.value ? "default" : "outline"} aria-pressed={filter === f.value} onClick={() => onFilter(f.value)}>
                                {f.label}
                            </Button>
                        ))}
                        <span className="text-muted-foreground ml-auto text-xs tabular-nums">{report.total} in total</span>
                    </div>
                    {report.items.length === 0 ? (
                        <p className="text-muted-foreground rounded-lg border px-3 py-6 text-center text-sm">Nothing unanswered. Good.</p>
                    ) : (
                        <ul className="divide-y rounded-lg border">
                            {report.items.map((item) => (
                                <li key={item.id} className="flex flex-wrap items-start gap-x-3 gap-y-1 px-3 py-2.5 text-sm">
                                    <span className="text-muted-foreground w-36 shrink-0 text-xs tabular-nums">{dateTime(item.createdAt)}</span>
                                    <Badge variant="outline">{STATUS_LABEL[item.status]}</Badge>
                                    <span className="min-w-0 flex-1">
                                        {item.question !== null ? (
                                            <span className="whitespace-pre-wrap">{item.question}</span>
                                        ) : (
                                            <span className="text-muted-foreground">
                                                {MODE_LABEL[item.mode]}
                                                {item.length !== null && `, ${item.length} characters`}
                                            </span>
                                        )}
                                    </span>
                                </li>
                            ))}
                        </ul>
                    )}
                    <Pager page={report.page} pageSize={report.pageSize} total={report.total} onPage={onPage} />
                </>
            )}
        </div>
    )
}

function WeeklyCounts({ weeks }: { weeks: AiUnansweredReport["weeks"] }) {
    const max = Math.max(1, ...weeks.map((w) => w.refused + w.uncited))
    return (
        <section aria-label="Unanswered per week" className="rounded-lg border p-3">
            <h3 className="mb-2 text-sm font-semibold">Last {weeks.length} weeks</h3>
            <ol className="space-y-1.5">
                {weeks.map((w) => {
                    const total = w.refused + w.uncited
                    return (
                        <li key={w.week} className="flex items-center gap-3 text-xs">
                            <span className="text-muted-foreground w-20 shrink-0 tabular-nums">{w.week}</span>
                            <span className="bg-muted h-2 min-w-0 flex-1 overflow-hidden rounded-full" aria-hidden>
                                <span className="bg-primary block h-full rounded-full" style={{ width: `${(total / max) * 100}%` }} />
                            </span>
                            <span className="w-40 shrink-0 tabular-nums">
                                {total} <span className="text-muted-foreground">{`(${w.refused} refused, ${w.uncited} uncited)`}</span>
                            </span>
                        </li>
                    )
                })}
            </ol>
        </section>
    )
}

function Pager({ page, pageSize, total, onPage }: { page: number; pageSize: number; total: number; onPage: (page: number) => void }) {
    const pages = Math.max(1, Math.ceil(total / pageSize))
    if (pages === 1) return null
    return (
        <nav aria-label="Pages" className="flex items-center justify-end gap-2 text-sm">
            <Button type="button" variant="outline" size="sm" disabled={page <= 1} onClick={() => onPage(page - 1)}>
                Previous
            </Button>
            <span className="text-muted-foreground tabular-nums">
                Page {page} of {pages}
            </span>
            <Button type="button" variant="outline" size="sm" disabled={page >= pages} onClick={() => onPage(page + 1)}>
                Next
            </Button>
        </nav>
    )
}
