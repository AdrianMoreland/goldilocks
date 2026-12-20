import type { RoadmapScopeDone, RoadmapScopeItem, RoadmapScopeView, RoadmapSection, RoadmapTask } from "@goldilocks/shared-types"

/**
 * The History tab's input from the scope files. The tab (history-model.ts) reads roadmap sections with checked tasks; the
 * scope files carry the same tasks under `### F-01 · Title` blocks, with the old section number on their `Was:` line. This
 * turns one into the other, so the History tab, its groups and its date table stay as they are.
 */

/** Flat `depth` list from a scope item into the nested tasks the history model walks. `line` is the task's order in the item. */
function nestTasks(item: RoadmapScopeItem): RoadmapTask[] {
    const roots: RoadmapTask[] = []
    const stack: RoadmapTask[] = []
    item.tasks.forEach((t, line) => {
        const task: RoadmapTask = { line, checked: t.checked, text: t.text, notes: [], children: [] }
        // A task nests under the nearest earlier task that is shallower; one that skips a level hangs off the closest parent.
        stack.length = Math.min(t.depth, stack.length)
        const parent = stack[stack.length - 1]
        if (parent) parent.children.push(task)
        else roots.push(task)
        stack.push(task)
    })
    return roots
}

function sectionOf(item: RoadmapScopeItem): RoadmapSection {
    const id = item.was ?? item.id
    return { key: id, id, title: item.title, note: null, depends: null, priority: item.priority, group: item.scope, headingLine: 0, body: item.body, tasks: nestTasks(item) }
}

/**
 * A line of the `## Done` list: `F-48 · Title (done 2026-12-19: PR #292)`. The part in brackets becomes a `*( )*` note, which is
 * where the history model looks for a date. A line with no date gives no task, so it is not listed with a made-up one.
 */
function sectionOfDone(done: RoadmapScopeDone): RoadmapSection | null {
    const at = done.text.indexOf(" (done ")
    if (at < 0) return null
    const task: RoadmapTask = { line: 0, checked: true, text: `${done.text.slice(0, at)} *${done.text.slice(at + 1)}*`, notes: [], children: [] }
    return { key: done.id, id: done.id, title: done.id, note: null, depends: null, priority: null, group: done.scope, headingLine: 0, body: "", tasks: [task] }
}

/** The scope view as roadmap sections: open items first, in file order, then the finished items. */
export function sectionsFromScope(view: Pick<RoadmapScopeView, "items" | "done">): RoadmapSection[] {
    const finished = view.done.map(sectionOfDone).filter((s): s is RoadmapSection => s !== null)
    return [...view.items.map(sectionOf), ...finished]
}
