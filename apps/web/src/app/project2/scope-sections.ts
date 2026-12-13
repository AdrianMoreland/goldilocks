import type { RoadmapScopeItem, RoadmapScopeTask, RoadmapSection, RoadmapTask } from "@goldilocks/shared-types"
import { SCOPE_LABEL } from "./scope-state"

/**
 * Shapes the open items of the scope files as the sections the roadmap cards, tree and board already draw,
 * so the same components show the roadmap whichever repository it is read from. Line numbers are only
 * identities here (nothing is written back).
 */
function nest(tasks: RoadmapScopeTask[], first: number): RoadmapTask[] {
    const roots: RoadmapTask[] = []
    const stack: RoadmapTask[] = []
    tasks.forEach((t, i) => {
        const node: RoadmapTask = { line: first + i, checked: t.checked, text: t.text, notes: [], children: [] }
        stack.length = Math.min(stack.length, t.depth)
        const parent = stack[stack.length - 1]
        if (parent) parent.children.push(node)
        else roots.push(node)
        stack.push(node)
    })
    return roots
}

export function scopeSections(items: RoadmapScopeItem[]): RoadmapSection[] {
    let line = 0
    return items.map((item) => {
        const headingLine = line
        line += item.tasks.length + 2
        return {
            key: item.id,
            id: item.id,
            title: item.title,
            note: [item.status, `effort ${item.effort}`, ...item.flags].join(" · "),
            depends: item.after.length > 0 ? item.after.join(", ") : null,
            priority: item.priority,
            group: SCOPE_LABEL[item.scope],
            headingLine,
            body: item.body,
            tasks: nest(item.tasks, headingLine + 1),
        }
    })
}
