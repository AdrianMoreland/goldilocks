import type { Commit } from "../devl/branch-graph"
import { laneTone } from "../devl/branch-graph-tones"
import type { HistoryItem } from "./history-model"

export type Order = "oldest" | "newest"

const BASIS_NOTE: Record<HistoryItem["basis"], string> = {
    pr: "date the PR merged",
    note: "date from the task's own note",
    parent: "built with its parent task",
}

/** Turns the dated tasks into branch-graph rows: one fixed lane per feature group, each task linked to the group's previous one. */
export function toCommits(items: HistoryItem[], order: Order): Commit[] {
    const laneOf = new Map<string, number>()
    for (const item of items) if (!laneOf.has(item.group.key)) laneOf.set(item.group.key, laneOf.size + 1)

    const previous = new Map<string, string>()
    const latest = new Map<string, string>()
    const commits = items.map((item): Commit => {
        const parent = previous.get(item.group.key)
        previous.set(item.group.key, item.key)
        latest.set(item.group.key, item.key)
        const tone = laneTone(item.group.tone)
        const body = [
            item.pr ? `PR #${item.pr.number}: ${item.pr.title}${item.pr.number === 1 ? " (the first PR; in place by then)" : ""}` : null,
            item.also.length ? `Also:\n${item.also.map((t) => `• ${t}`).join("\n")}` : null,
        ]
            .filter(Boolean)
            .join("\n\n")
        return {
            sha: item.key,
            message: item.text,
            body: body || undefined,
            author: { name: [item.sectionId, item.sectionTitle].filter(Boolean).join(" "), initials: item.sectionId, className: tone.chip },
            date: item.date,
            parents: parent ? [parent] : [],
            lane: laneOf.get(item.group.key),
            tone: item.group.tone,
            label: item.pr ? `#${item.pr.number}` : "note",
            note: BASIS_NOTE[item.basis],
        }
    })
    const heads = new Set(latest.values())
    for (const commit of commits) {
        if (heads.has(commit.sha)) {
            const item = items.find((i) => i.key === commit.sha)!
            commit.refs = [{ name: item.group.key, type: "branch" }]
        }
    }
    return order === "oldest" ? commits : commits.reverse()
}
