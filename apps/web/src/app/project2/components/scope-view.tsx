import { useMemo, useState } from "react"
import { useSearchParams } from "react-router-dom"
import type { RoadmapScope } from "@goldilocks/shared-types"
import { cn } from "@/lib/utils"
import { StatusDot } from "@/components/status-dot"
import { RoadmapMarkdown } from "../../project/components/roadmap-markdown"
import { noteForItem } from "../scope-state"
import { NO_FILTER, sectionMatches, type RoadmapFilter } from "../roadmap-state"
import { scopeSections } from "../scope-sections"
import { scopeCounts } from "../scope-state"
import { useQueueNote } from "../use-queue-note"
import { BoardTab } from "./board-tab"
import { OverviewTab } from "./overview-tab"
import { RoadmapTree } from "./roadmap-tree"
import { SectionModeContext } from "./section-mode"
import { ScopeBanner } from "./scope-banner"
import { ScopeQueue } from "./scope-queue"
import { SectionSheet } from "./section-sheet"

const TABS = [
    { key: "overview", label: "Overview" },
    { key: "roadmap", label: "Roadmap" },
    { key: "board", label: "Board" },
    { key: "now", label: "Now" },
    { key: "decisions", label: "Decisions" },
    { key: "queue", label: "Queue" },
] as const

type TabKey = (typeof TABS)[number]["key"]

function Decisions({ decisions }: { decisions: RoadmapScope["view"]["decisions"] }) {
    const open = decisions.filter((d) => !d.settled)
    const settled = decisions.filter((d) => d.settled)
    return (
        <div className="flex flex-col gap-5">
            <section aria-label="Open decisions" className="flex flex-col gap-2">
                <h2 className="text-sm font-medium">Waiting on you</h2>
                {open.length === 0 ? (
                    <p className="text-muted-foreground text-sm">No open decisions.</p>
                ) : (
                    <ul className="flex flex-col divide-y rounded-xl border">
                        {open.map((d) => (
                            <li key={d.id} className="flex items-start gap-3 px-4 py-3">
                                <StatusDot tone="warn" className="mt-2" />
                                <div className="min-w-0">
                                    <p className="text-sm">
                                        <span className="text-muted-foreground mr-2 font-mono text-xs tabular-nums">{d.id}</span>
                                        {d.title}
                                    </p>
                                    <p className="text-muted-foreground mt-1 text-xs">
                                        Until decided: {d.default ?? "no default"}
                                        {d.blocks ? ` · blocks ${d.blocks}` : ""}
                                    </p>
                                </div>
                            </li>
                        ))}
                    </ul>
                )}
            </section>
            <section aria-label="Settled decisions" className="flex flex-col gap-2">
                <h2 className="text-sm font-medium">Settled</h2>
                <ul className="flex flex-col divide-y rounded-xl border">
                    {settled.map((d) => (
                        <li key={d.id} className="px-4 py-3 text-sm break-words">
                            <span className="text-muted-foreground mr-2 font-mono text-xs tabular-nums">{d.id}</span>
                            {d.text}
                        </li>
                    ))}
                </ul>
            </section>
        </div>
    )
}

/**
 * The roadmap as read from the scope files (roadmap 1.20): what to do now, the open items, the decisions, and
 * the queue. The page is a view plus a queue; it never edits the files. The tab lives in the URL (?tab=items).
 */
export function ScopeView({ scope }: { scope: RoadmapScope }) {
    const [params, setParams] = useSearchParams()
    const tab: TabKey = TABS.find((t) => t.key === params.get("tab"))?.key ?? "overview"
    const counts = scopeCounts(scope.view)
    const [filter, setFilter] = useState<RoadmapFilter>(NO_FILTER)
    const sections = useMemo(() => scopeSections(scope.view.items), [scope.view.items])
    const visible = useMemo(() => sections.filter((s) => sectionMatches(s, filter)), [sections, filter])
    const openKey = params.get("s") ?? undefined
    const { mutate: queueNote } = useQueueNote()
    const mode = useMemo(
        () => ({
            readOnly: true,
            onNote: (id: string, text: string) => {
                const item = scope.view.items.find((i) => i.id === id)
                if (item) queueNote(noteForItem(item, text))
            },
        }),
        [scope.view.items, queueNote],
    )
    const badge: Record<TabKey, number | null> = {
        overview: null,
        roadmap: counts.open,
        board: counts.open,
        now: null,
        decisions: counts.decisions,
        queue: null,
    }
    const open = (key: string | null) =>
        setParams(
            (prev) => {
                const p = new URLSearchParams(prev)
                if (key === null) p.delete("s")
                else p.set("s", key)
                return p
            },
            { replace: true },
        )
    const select = (next: TabKey) =>
        setParams(
            (prev) => {
                const p = new URLSearchParams(prev)
                p.delete("s")
                if (next === "overview") p.delete("tab")
                else p.set("tab", next)
                return p
            },
            { replace: true },
        )

    return (
        <SectionModeContext.Provider value={mode}>
            <div className="flex flex-col gap-4">
                <ScopeBanner scope={scope} />

                <div>
                    <h1 className="text-2xl font-semibold tracking-tight">Goldilocks roadmap</h1>
                    <p className="text-muted-foreground mt-1 max-w-prose text-sm">Read from the scope files. Change them at a laptop; notes added here are queued and filed there.</p>
                </div>

                <div role="tablist" aria-label="Roadmap views" className="border-border -mb-1 flex gap-1 overflow-x-auto border-b">
                    {TABS.map(({ key, label }) => (
                        <button
                            key={key}
                            type="button"
                            role="tab"
                            aria-selected={tab === key}
                            onClick={() => select(key)}
                            className={cn(
                                "-mb-px flex cursor-pointer items-center gap-2 border-b-2 px-3.5 py-2.5 text-sm font-medium whitespace-nowrap transition-colors",
                                tab === key ? "border-primary text-foreground" : "text-muted-foreground hover:text-foreground border-transparent",
                            )}
                        >
                            {label}
                            {badge[key] !== null && <span className="bg-muted rounded-full px-1.5 py-0.5 font-mono text-[11px] tabular-nums">{badge[key]}</span>}
                        </button>
                    ))}
                </div>

                {scope.empty ? (
                    <p className="text-muted-foreground rounded-xl border border-dashed px-4 py-8 text-center text-sm">The scope files have not been pulled yet. Press Refresh above.</p>
                ) : (
                    <>
                        {tab === "overview" && <OverviewTab sections={sections} onOpen={open} onGoBoard={() => select("board")} />}
                        {tab === "roadmap" && (
                            <RoadmapTree
                                sections={visible}
                                totalSections={sections.length}
                                filter={filter}
                                openKey={openKey}
                                busy
                                onFilter={setFilter}
                                onToggle={(key) => open(key === openKey ? null : key)}
                                onEdit={() => undefined}
                            />
                        )}
                        {tab === "board" && <BoardTab sections={sections} onOpen={open} />}
                        {tab === "now" &&
                            (scope.view.now ? (
                                <article className="max-w-3xl">
                                    <RoadmapMarkdown>{scope.view.now}</RoadmapMarkdown>
                                </article>
                            ) : (
                                <p className="text-muted-foreground text-sm">There is no NOW file in the roadmap repository yet.</p>
                            ))}
                        {tab === "decisions" && <Decisions decisions={scope.view.decisions} />}
                    </>
                )}
                {tab === "queue" && <ScopeQueue />}
                {(tab === "overview" || tab === "board") && (
                    <SectionSheet section={sections.find((s) => s.key === openKey)} hideDone={filter.hideDone} busy onEdit={() => undefined} onClose={() => open(null)} />
                )}
            </div>
        </SectionModeContext.Provider>
    )
}
