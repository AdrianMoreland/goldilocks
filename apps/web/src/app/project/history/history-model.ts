import type { RoadmapSection, RoadmapTask } from "@goldilocks/shared-types"
import { DONE_DATES, PULL_REQUESTS, type DoneDate } from "./done-dates"

/**
 * The History tab's data: every finished roadmap task with the date it was built, the pull request that built it and the
 * feature group (branch) it belongs to. Pure, so it is tested without the page.
 */

export interface HistoryGroup {
    key: string
    label: string
    /** Index into the branch graph's colour list. */
    tone: number
    /** Section IDs (`0.12`) in the group. A section in none of them goes to "Other". */
    sections: string[]
}

/** The branches. Colours follow the app's areas: red for the dashboard, blue for stock, and so on. */
export const HISTORY_GROUPS: HistoryGroup[] = [
    { key: "dashboard", label: "Dashboard and price feed", tone: 0, sections: ["0.3", "0.4", "0.5"] },
    { key: "stock", label: "Stock, imports and serials", tone: 1, sections: ["1.11", "1.12", "1.19", "1.21"] },
    { key: "redesign", label: "Analytics, CRM and redesign", tone: 2, sections: ["1.22"] },
    { key: "pricing", label: "Pricing engine", tone: 3, sections: ["0.1", "0.2", "0.11", "0.13", "1.1"] },
    { key: "security", label: "Security and access", tone: 4, sections: ["0.6", "0.12"] },
    { key: "reliability", label: "Reliability and monitoring", tone: 5, sections: ["0.7", "0.9", "0.14"] },
    { key: "roadmap", label: "Roadmap tool", tone: 6, sections: ["1.2", "1.20"] },
    { key: "market", label: "Market history", tone: 7, sections: ["1.3", "1.14", "1.16"] },
    { key: "ci", label: "CI, tests and docs", tone: 8, sections: ["0.10"] },
    { key: "knowledge", label: "Knowledge Center and assistant", tone: 9, sections: ["1.4", "1.5", "1.17"] },
    { key: "site", label: "Public site", tone: 10, sections: [] },
]

const OTHER: HistoryGroup = { key: "other", label: "Other", tone: 11, sections: [] }

export function groupOf(sectionId: string): HistoryGroup {
    const named = HISTORY_GROUPS.find((g) => g.sections.includes(sectionId))
    if (named) return named
    if (sectionId.startsWith("2.")) return HISTORY_GROUPS.find((g) => g.key === "site") ?? OTHER
    return OTHER
}

export type DateBasis = "pr" | "note" | "parent"

export interface HistoryItem {
    /** Stable across renders: section key and the task's line. */
    key: string
    sectionId: string
    sectionTitle: string
    group: HistoryGroup
    /** The task line without Markdown marks, notes or the effort suffix. */
    text: string
    /** ISO date-time (a PR merge) or date (from a note). */
    date: string
    pr: { number: number; title: string } | null
    basis: DateBasis
    /** The first `PR #n` the task's own text or notes name; it only orders tasks that share a date. */
    mentionedPr: number | null
    /** Finished subtasks folded into this one because they were built at the same time. */
    also: string[]
}

export interface RoadmapHistory {
    /** Oldest first. */
    items: HistoryItem[]
    /** Finished tasks no source gives a date for. */
    undated: { sectionId: string; text: string }[]
}

const norm = (s: string) => s.toLowerCase().replace(/[*_`]/g, "").replace(/\s+/g, " ").trim()

/** Plain text for display: no notes in `*( )*`, no bold or code marks, no priority emoji, no "- S" effort (or what follows it). */
export function cleanTaskText(text: string): string {
    return text
        .replace(/\*\(.*?\)\*/g, "")
        .replace(/\*\*|`/g, "")
        .replace(/[🔴🟠🟡⚪]/gu, "")
        .replace(/\s+-\s+(S|M|L|XL)(\.\s.*|\s*\(.*\))?\s*$/, "")
        .replace(/\s+/g, " ")
        .trim()
        .replace(/[:.]$/, "")
}

const NOTE_DATE = /\b(?:done|live)\b[^)]*?(\d{4}-\d{2}-\d{2})/i

/** The date a task's own text or notes give, if any: `*(done 2026-10-25: …)*`, `live 2026-11-12`, `Done … on 2026-10-01`. */
export function noteDate(task: RoadmapTask): string | null {
    const match = NOTE_DATE.exec([task.text, ...task.notes].join(" "))
    return match?.[1] ?? null
}

const MENTIONED_PR = /\bPR\s*#(\d+)/i

/** The first pull request number the task's text or notes name, if any: `(done 2026-12-20: PR #306, …)`. */
export function mentionedPr(task: RoadmapTask): number | null {
    const match = MENTIONED_PR.exec([task.text, ...task.notes].join(" "))
    return match ? Number(match[1]) : null
}

function entryFor(sectionId: string, task: RoadmapTask, entries: DoneDate[]): DoneDate | undefined {
    const text = norm(task.text)
    return entries.find((e) => e.section === sectionId && text.includes(norm(e.match)))
}

interface Resolved {
    date: string
    pr: number | null
    basis: DateBasis
}

export function buildHistory(sections: RoadmapSection[], entries: DoneDate[] = DONE_DATES): RoadmapHistory {
    const items: HistoryItem[] = []
    const undated: RoadmapHistory["undated"] = []

    for (const section of sections) {
        if (!section.id) continue
        const sectionId = section.id
        const group = groupOf(sectionId)

        const resolve = (task: RoadmapTask, parent: Resolved | null): Resolved | null => {
            const entry = entryFor(sectionId, task, entries)
            const pr = entry ? PULL_REQUESTS[entry.pr] : undefined
            if (entry && pr) return { date: pr.merged, pr: entry.pr, basis: "pr" }
            const fromNote = noteDate(task)
            // A note on the same day as the parent's PR is that PR, so the subtask folds into it.
            if (fromNote && parent?.date.startsWith(fromNote)) return { ...parent, basis: "parent" }
            if (fromNote) return { date: fromNote, pr: null, basis: "note" }
            return parent ? { ...parent, basis: "parent" } : null
        }

        // `owner` is the item a finished subtask folds into when it shares its date and PR.
        const walk = (tasks: RoadmapTask[], parent: Resolved | null, owner: HistoryItem | null) => {
            for (const task of tasks) {
                if (!task.checked) {
                    walk(task.children, null, null)
                    continue
                }
                const resolved = resolve(task, parent)
                const text = cleanTaskText(task.text)
                if (!resolved) {
                    undated.push({ sectionId, text })
                    walk(task.children, null, null)
                    continue
                }
                const sameAsOwner = owner && parent && resolved.date === parent.date && resolved.pr === parent.pr
                if (sameAsOwner) {
                    owner.also.push(text)
                    walk(task.children, resolved, owner)
                    continue
                }
                const pr = resolved.pr === null ? null : { number: resolved.pr, title: PULL_REQUESTS[resolved.pr]!.title }
                const item: HistoryItem = { key: `${section.key}:${task.line}`, sectionId, sectionTitle: section.title, group, text, date: resolved.date, pr, basis: resolved.basis, mentionedPr: mentionedPr(task), also: [] }
                items.push(item)
                walk(task.children, resolved, item)
            }
        }
        walk(section.tasks, null, null)
    }

    // Oldest first. Tasks with the same date go by PR number (the one in the table, else the one their note names); one PR's tasks stay together in roadmap order.
    const at = (item: HistoryItem) => (item.date.includes("T") ? item.date : `${item.date}T23:59:59Z`)
    items.sort((a, b) => at(a).localeCompare(at(b)) || (a.pr?.number ?? a.mentionedPr ?? 0) - (b.pr?.number ?? b.mentionedPr ?? 0))
    return { items, undated }
}
