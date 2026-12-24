import { Link } from "react-router-dom"
import type { AnalyticsPreset, ChatbotAnalytics } from "@goldilocks/shared-types"
import { useMyPermissions } from "@/api/permissions.api"
import { dayLabel, fmt, PRESET_LABEL } from "../format"
import { useAnalyticsTab } from "../tabs/use-tab"
import { TabError } from "../tabs/tab-error"
import { ChartCard, Empty, TabSkeleton } from "./kit"

/**
 * How staff rated the assistant's answers in the range: counts only, never a question or an answer. Behind the
 * assistant usage permission (admins unless an admin grants it), which the API enforces too.
 */
export function AnswerRatings({ preset }: { preset: AnalyticsPreset }) {
    const permissions = useMyPermissions()
    if (!permissions.can("assistant.usage")) return null
    return <AnswerRatingsData preset={preset} canOpenAssistant={permissions.can("page.assistant")} />
}

/** Split out so that someone without the permission never asks the API. */
function AnswerRatingsData({ preset, canOpenAssistant }: { preset: AnalyticsPreset; canOpenAssistant: boolean }) {
    const q = useAnalyticsTab("chatbot", preset)
    return (
        <ChartCard
            title="Assistant answer ratings"
            description={`Thumbs up or down from staff · ${PRESET_LABEL[preset].toLowerCase()}`}
            action={
                canOpenAssistant && (
                    <Link to="/assistant?tab=usage" className="text-muted-foreground hover:text-foreground text-xs underline underline-offset-2">
                        Assistant usage
                    </Link>
                )
            }
        >
            {q.isPending ? <TabSkeleton /> : q.isError ? <TabError onRetry={() => void q.refetch()} /> : <AnswerRatingsView feedback={q.data.feedback} />}
        </ChartCard>
    )
}

export function AnswerRatingsView({ feedback }: { feedback: ChatbotAnalytics["feedback"] }) {
    const { helpful, notHelpful, since } = feedback
    const rated = helpful + notHelpful
    if (rated === 0) return <Empty>{since ? "No ratings in this range." : "No answers have been rated yet."}</Empty>
    const figures = [
        { label: "Helpful", value: fmt.count(helpful) },
        { label: "Not helpful", value: fmt.count(notHelpful) },
        { label: "Share helpful", value: fmt.pct(helpful / rated, 0) },
    ]
    return (
        <>
            <dl className="grid grid-cols-3 gap-3">
                {figures.map((f) => (
                    <div key={f.label} className="min-w-0">
                        <dt className="text-muted-foreground text-xs">{f.label}</dt>
                        <dd className="text-2xl font-semibold tabular-nums">{f.value}</dd>
                    </div>
                ))}
            </dl>
            {since && <p className="text-muted-foreground text-xs">Ratings are counted from {dayLabel(since)}.</p>}
        </>
    )
}
