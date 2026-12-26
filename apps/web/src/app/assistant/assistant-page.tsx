import { useEffect, useMemo, useRef, useState } from "react"
import { useSearchParams } from "react-router-dom"
import { ArrowUp, Loader2, MessageSquarePlus, Sparkles } from "lucide-react"
import { aiInputLimit, type AiMode, type ChatbotAnalytics, type TokenAnalytics } from "@goldilocks/shared-types"
import { BaseLayout } from "@/components/layouts/base-layout"
import { Button } from "@/components/ui/button"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { UNDERLINE_TAB, UNDERLINE_TAB_LIST } from "@/lib/underline-tabs"
import { useAiAssistant } from "@/hooks/use-ai-assistant.hook"
import { useKnowledgeLibrary } from "@/hooks/use-knowledge.hook"
import { useMyPermissions } from "@/api/permissions.api"
import { useAuth } from "@/contexts/auth-context"
import { useAssistantAccess } from "@/hooks/use-assistant-access.hook"
import { UnansweredReport } from "./unanswered-report"
import { ReplyStyleEditor } from "@/app/admin/components/assistant/reply-style-editor"
import { cn } from "@/lib/utils"
import { ExchangeView, MODE_ORDER, MODES } from "@/app/knowledge/components/assistant-panel"
import { AskInputs } from "@/app/knowledge/components/ask-inputs"
import { submissionFor } from "@/app/knowledge/components/ask-submission"
import { ChartCard, Empty, KpiRow, TabSkeleton } from "@/app/analytics/components/kit"
import { Columns, Donut, RankedBars, WeekHourHeatmap } from "@/app/analytics/components/charts"
import { RangeSelect, type Range } from "@/app/analytics/components/range"
import { SINGLE } from "@/app/analytics/components/colors"
import { dayLabel, fmt, titleCase } from "@/app/analytics/format"
import { useAnalyticsTab } from "@/app/analytics/tabs/use-tab"
import { TabError } from "@/app/analytics/tabs/tab-error"

const MODE_TAB: Record<AiMode, string> = { procedures: "Procedures", email: "Email reply", whatsapp: "WhatsApp reply" }
const SUGGESTIONS: Record<AiMode, string[]> = {
    procedures: ["How do I post a collection in BC?", "Price for 5 Maple Leafs?", "When is ID needed?"],
    email: [],
    whatsapp: [],
}

/** The Assistant page: a full conversation (Chat), and how the assistant is used (Usage, for people allowed to see it). */
export function AssistantView() {
    const permissions = useMyPermissions()
    const canUsage = permissions.can("assistant.usage")
    const [params, setParams] = useSearchParams()
    const { isAdmin } = useAuth()
    const requested = params.get("tab")
    const tab = requested === "usage" && canUsage ? "usage" : requested === "unanswered" && isAdmin ? "unanswered" : "chat"
    const [range, setRange] = useState<Range>({ preset: "month" })
    return (
        <BaseLayout title="Assistant" description="Ask about procedures and prices, or draft a reply to a customer" headerActions={tab === "usage" ? () => <RangeSelect value={range} onChange={setRange} /> : undefined}>
            <div className="px-4 lg:px-6">
                <Tabs value={tab} onValueChange={(v) => setParams(v === "chat" ? {} : { tab: v }, { replace: true })} className="gap-4">
                    {(canUsage || isAdmin) && (
                        <TabsList className={UNDERLINE_TAB_LIST}>
                            <TabsTrigger value="chat" className={UNDERLINE_TAB}>Chat</TabsTrigger>
                            {canUsage && <TabsTrigger value="usage" className={UNDERLINE_TAB}>Usage</TabsTrigger>}
                            {isAdmin && <TabsTrigger value="unanswered" className={UNDERLINE_TAB}>Unanswered</TabsTrigger>}
                        </TabsList>
                    )}
                    <TabsContent value="chat">
                        <ChatOrNotice />
                    </TabsContent>
                    {canUsage && (
                        <TabsContent value="usage">
                            <Usage range={range} />
                        </TabsContent>
                    )}
                    {isAdmin && (
                        <TabsContent value="unanswered">
                            <div className="space-y-8">
                                <UnansweredReport />
                                <ReplyStyleEditor />
                            </div>
                        </TabsContent>
                    )}
                </Tabs>
            </div>
        </BaseLayout>
    )
}

// Thumb-sized on a phone.
const REPORT_TAB = cn(UNDERLINE_TAB, "max-sm:min-h-[44px] phone:min-h-[44px]")

/** Usage and unanswered questions without the chat, for Manage. Each keeps the rule its tab on the Assistant page has. */
export function AssistantReports() {
    const { can } = useMyPermissions()
    const { isAdmin } = useAuth()
    const canUsage = can("page.assistant") && can("assistant.usage")
    const [range, setRange] = useState<Range>({ preset: "month" })
    return (
        <Tabs defaultValue={canUsage ? "usage" : "unanswered"} className="gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <TabsList className={UNDERLINE_TAB_LIST}>
                    {canUsage && <TabsTrigger value="usage" className={REPORT_TAB}>Usage</TabsTrigger>}
                    {isAdmin && <TabsTrigger value="unanswered" className={REPORT_TAB}>Unanswered</TabsTrigger>}
                </TabsList>
                {canUsage && <RangeSelect value={range} onChange={setRange} />}
            </div>
            {canUsage && (
                <TabsContent value="usage">
                    <Usage range={range} rangeAt="beside the tabs" />
                </TabsContent>
            )}
            {isAdmin && (
                <TabsContent value="unanswered">
                    <div className="space-y-8">
                        <UnansweredReport />
                        <ReplyStyleEditor />
                    </div>
                </TabsContent>
            )}
        </Tabs>
    )
}

/** The chat, with only the modes this person may use (the API refuses the rest); a short notice when they may not ask at all. */
export function ChatOrNotice() {
    const { ask, modes } = useAssistantAccess()
    if (!ask) {
        return (
            <p role="note" className="bg-muted/50 rounded-lg border px-3 py-2 text-sm">
                You don’t have access to ask the assistant. An admin can turn it on for you in Roles & permissions.
            </p>
        )
    }
    return <Chat modes={modes} />
}

function Chat({ modes }: { modes: AiMode[] }) {
    const assistant = useAiAssistant(true)
    const { library } = useKnowledgeLibrary()
    const [mode, setMode] = useState<AiMode>("procedures")
    const [draft, setDraft] = useState("")
    // The staff member's notes for a draft (F-56). Kept while switching modes, never sent with a procedures question.
    const [notes, setNotes] = useState("")
    const endRef = useRef<HTMLDivElement>(null)
    const info = MODES[mode]
    const limit = aiInputLimit(mode)
    const off = assistant.status && !assistant.status.enabled
    const canSend = draft.trim().length > 0 && !assistant.pending && !off
    // This conversation's questions, newest first: the left column, as in the docked panel's session.
    const asked = useMemo(() => [...assistant.exchanges].reverse(), [assistant.exchanges])
    const title = assistant.exchanges[0]?.question?.slice(0, 60) ?? "New question"

    useEffect(() => {
        endRef.current?.scrollIntoView({ block: "end" })
    }, [assistant.exchanges, assistant.pending])

    const submit = async () => {
        if (!canSend) return
        const submission = submissionFor({ mode, question: draft, notes })
        setDraft("")
        if (submission.mode !== "procedures") setNotes("")
        await assistant.send(submission)
    }

    return (
        <div className="grid min-h-[70vh] gap-4 lg:grid-cols-[260px_minmax(0,1fr)]">
            <aside className="bg-card hidden flex-col gap-1.5 rounded-xl border p-3 lg:flex">
                <Button className="cursor-pointer justify-start" onClick={assistant.clear}>
                    <MessageSquarePlus aria-hidden /> New question
                </Button>
                <div className="text-muted-foreground mt-3 px-1 text-[11px] font-semibold tracking-wide uppercase">This conversation</div>
                {asked.length === 0 ? (
                    <p className="text-muted-foreground px-1 text-sm">Your questions appear here.</p>
                ) : (
                    asked.map((e) => (
                        <div key={e.id} className="hover:bg-muted truncate rounded-md px-2 py-1.5 text-sm" title={e.question}>
                            {e.question}
                        </div>
                    ))
                )}
            </aside>
            <section className="bg-card flex min-h-[70vh] min-w-0 flex-col rounded-xl border">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b p-4">
                    <div className="min-w-0">
                        <h2 className="truncate font-semibold">{title}</h2>
                        <p className="text-muted-foreground text-sm">Answers come only from approved procedures. Check figures before sending.</p>
                    </div>
                    <div role="tablist" aria-label="What to ask" className="bg-muted flex gap-1 rounded-lg p-1">
                        {MODE_ORDER.filter((id) => modes.includes(id)).map((id) => (
                            <button
                                key={id}
                                type="button"
                                role="tab"
                                aria-selected={mode === id}
                                onClick={() => setMode(id)}
                                className={cn(
                                    "rounded-md px-3 py-1 text-sm font-medium transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none",
                                    mode === id ? "bg-background text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground",
                                )}
                            >
                                {MODE_TAB[id]}
                            </button>
                        ))}
                    </div>
                </div>
                {off && (
                    <p role="note" className="bg-muted/50 m-4 mb-0 rounded-lg border px-3 py-2 text-sm">
                        The assistant is switched off on this server.
                    </p>
                )}
                <div className="flex-1 space-y-5 overflow-y-auto p-4">
                    {assistant.exchanges.length === 0 ? (
                        <div className="text-muted-foreground mx-auto flex max-w-md flex-col items-center gap-2 py-12 text-center text-sm">
                            <Sparkles className="text-primary-text size-6" aria-hidden />
                            <p className="text-foreground font-medium">{info.blurb}</p>
                            <p>{info.isDraft ? "Paste the message below, then send. The reply comes with notes for you, and live prices when the customer asks." : "Type your question below. Prices it quotes are live and match the product table."}</p>
                        </div>
                    ) : (
                        assistant.exchanges.map((exchange) => <ExchangeView key={exchange.id} exchange={exchange} library={library} onNavigate={() => undefined} />)
                    )}
                    {assistant.pending && (
                        <p className="text-muted-foreground flex items-center gap-2 text-sm" role="status">
                            <Loader2 className="size-4 animate-spin" aria-hidden /> {info.pendingText}
                        </p>
                    )}
                    <div ref={endRef} />
                </div>
                <form
                    className="border-t p-3"
                    onSubmit={(event) => {
                        event.preventDefault()
                        void submit()
                    }}
                >
                    <div className="flex items-end gap-2">
                        <AskInputs
                            mode={mode}
                            question={draft}
                            notes={notes}
                            onQuestion={setDraft}
                            onNotes={setNotes}
                            onSubmit={() => void submit()}
                            placeholder={mode === "procedures" ? "Ask about a procedure: VAT, ID checks, weekend pricing…" : info.placeholder}
                            variant="page"
                        />
                        <Button type="submit" disabled={!canSend} className="cursor-pointer" title={info.isDraft ? "Draft a reply (Ctrl+Enter)" : "Send (Enter)"}>
                            <ArrowUp aria-hidden /> Send
                        </Button>
                    </div>
                    <div className="text-muted-foreground mt-2 flex flex-wrap items-center gap-1.5 text-xs">
                        {SUGGESTIONS[mode].map((s) => (
                            <button key={s} type="button" onClick={() => setDraft(s)} className="hover:bg-muted rounded-full border px-2.5 py-0.5">
                                {s}
                            </button>
                        ))}
                        <span className="ml-auto tabular-nums">
                            {draft.length}/{limit}
                        </span>
                    </div>
                </form>
            </section>
        </div>
    )
}

const MODE: Record<string, string> = { procedures: "Procedure questions", email: "Email replies", whatsapp: "WhatsApp replies" }
const usd = (n: number) => `$${n < 1 ? n.toFixed(3) : n.toFixed(2)}`
const tokensCompact = (n: number) => new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 }).format(n)

function Usage({ range, rangeAt = "in the page header" }: { range: Range; rangeAt?: string }) {
    const q = useAnalyticsTab("chatbot", range.preset)
    const t = useAnalyticsTab("tokens", range.preset)
    return (
        <div className="space-y-4">
            <p className="text-muted-foreground text-sm">How the assistant is used, what it answers and what it costs. The range is {rangeAt}.</p>
            {q.isPending ? (
                <TabSkeleton />
            ) : q.isError ? (
                <TabError onRetry={() => void q.refetch()} />
            ) : (
                <UsageBody d={q.data} tokens={t.data} tokensError={t.isError} />
            )}
        </div>
    )
}

function UsageBody({ d, tokens, tokensError }: { d: ChatbotAnalytics; tokens: TokenAnalytics | undefined; tokensError: boolean }) {
    const asked = d.outcome.reduce((a, s) => a + s.value, 0)
    const rated = d.feedback.helpful + d.feedback.notHelpful
    return (
        <>
            <KpiRow kpis={d.kpis} />
            <QuestionsPerDay />
            <ChartCard
                title="Token usage"
                description="Tokens per day: new input, cached input and output"
                action={
                    tokens && (
                        <div className="text-right">
                            <div className="text-xl font-semibold tabular-nums">{usd(tokens.costUsd)}</div>
                            <div className="text-muted-foreground text-xs">
                                cost in the range · {tokensCompact(tokens.byDay.reduce((a, x) => a + x.input + x.output, 0))} tokens
                            </div>
                        </div>
                    )
                }
            >
                {tokensError ? (
                    <Empty>Token usage isn&apos;t available right now.</Empty>
                ) : !tokens ? (
                    <TabSkeleton />
                ) : tokens.byDay.length === 0 ? (
                    <Empty>No questions in this range.</Empty>
                ) : (
                    <Columns
                        data={tokens.byDay.map((x) => ({ day: x.day, input: Math.max(0, x.input - x.cachedInput), cached: x.cachedInput, output: x.output }))}
                        xKey="day"
                        xFormat={dayLabel}
                        stacked
                        series={[
                            { key: "input", label: "Input", color: "var(--chart-1)" },
                            { key: "cached", label: "Cached input", color: "var(--chart-2)" },
                            { key: "output", label: "Output", color: "var(--chart-3)" },
                        ]}
                        format={tokensCompact}
                    />
                )}
            </ChartCard>
            <div className="grid gap-4 xl:grid-cols-3">
                <ChartCard title="Outcome">
                    {asked === 0 ? <Empty>No questions.</Empty> : <Donut data={d.outcome.map((o) => ({ label: titleCase(o.label), value: o.value }))} center={fmt.count(asked)} sub="questions" format={fmt.count} />}
                </ChartCard>
                <ChartCard title="What it is used for, and answer time" className="xl:col-span-2" description="Questions by use, and the average time to answer them">
                    <div className="grid gap-4 sm:grid-cols-2">
                        <div className="min-w-0 space-y-1">
                            <div className="text-muted-foreground text-xs">Questions</div>
                            {d.byMode.length === 0 ? <Empty>No questions.</Empty> : <RankedBars data={d.byMode.map((m) => ({ label: MODE[m.label] ?? m.label, value: m.value }))} format={fmt.count} />}
                        </div>
                        <div className="min-w-0 space-y-1">
                            <div className="text-muted-foreground text-xs">Average answer time</div>
                            {d.latencyByMode.length === 0 ? <Empty>No questions.</Empty> : <RankedBars data={d.latencyByMode.map((m) => ({ label: MODE[m.label] ?? m.label, value: m.value }))} format={fmt.seconds} />}
                        </div>
                    </div>
                </ChartCard>
            </div>
            <div className="grid gap-4 xl:grid-cols-[2fr_1fr]">
                <ChartCard title="When people ask" description="By weekday and hour (Dublin time)">
                    {d.hours.every((c) => c.value === 0) ? <Empty>No questions in this range.</Empty> : <WeekHourHeatmap cells={d.hours} unit="questions" />}
                </ChartCard>
                <ChartCard title="Helpful?" description="Thumbs up or down on answers" notes={d.notes} chart="feedback">
                    {rated === 0 ? (
                        <Empty>{d.feedback.since ? "No ratings yet." : "Ratings start when the buttons go live."}</Empty>
                    ) : (
                        <div className="space-y-1">
                            <div className="text-3xl font-semibold tabular-nums">{fmt.pct(d.feedback.helpful / rated, 0)}</div>
                            <div className="text-muted-foreground text-xs">
                                helpful · {d.feedback.helpful} up, {d.feedback.notHelpful} down
                            </div>
                        </div>
                    )}
                </ChartCard>
            </div>
            <ChartCard title="Recent questions" description="Reply requests show only their length: they hold customer messages">
                {d.recent.length === 0 ? (
                    <Empty>No questions in this range.</Empty>
                ) : (
                    <ul className="divide-y text-sm">
                        {d.recent.map((r) => (
                            <li key={`${r.at}:${r.text}`} className="flex items-center justify-between gap-3 py-2">
                                <span className="min-w-0 truncate">{r.text}</span>
                                <span className="text-muted-foreground shrink-0 text-xs tabular-nums">{titleCase(r.status)} · {fmt.seconds(r.seconds)}</span>
                            </li>
                        ))}
                    </ul>
                )}
            </ChartCard>
        </>
    )
}

/** Questions per day has its own range (this month, year to date or custom), whatever the tab's range bar says. */
function QuestionsPerDay() {
    const [range, setRange] = useState<Range>({ preset: "month" })
    const q = useAnalyticsTab("chatbot", range.preset)
    return (
        <ChartCard title="Questions per day" action={<RangeSelect value={range} onChange={setRange} options={["month", "ytd"]} custom={false} label="Questions per day range" />}>
            {q.isError ? <TabError onRetry={() => void q.refetch()} /> : !q.data ? <TabSkeleton /> : q.data.byDay.length === 0 ? <Empty>No questions in this range.</Empty> : <Columns data={q.data.byDay} xKey="day" xFormat={dayLabel} series={[{ key: "value", label: "Questions", color: SINGLE }]} format={fmt.count} />}
        </ChartCard>
    )
}
