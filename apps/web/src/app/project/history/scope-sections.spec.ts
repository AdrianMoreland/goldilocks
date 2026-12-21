import { describe, expect, it } from "vitest"
import { parseRoadmap, parseScopeFile, type RoadmapSection } from "@goldilocks/shared-types"
import { buildHistory } from "./history-model"
import { sectionsFromScope } from "./scope-sections"
import type { DoneDate } from "./done-dates"

// The same two sections twice: as the old single file, and as scope-file blocks with `Was:` lines.
const OLD = `# Roadmap

# PHASE 0 - Harden

## 0.3 Data freshness 🟠

- [x] Countdown to next scheduled fetch
- [x] Retry button per failed metal fetch - S *(done 2026-11-19: on the cards)*
- [ ] Not built yet

## 0.6 Security baseline 🔴

- [x] **Transactional audit log** for product changes
  - [x] A Postgres \`audit\` table written in the same transaction
- [ ] Row-Level Security
  - [x] Raise the password minimum *(done 2026-10-25: now 10)*
`

const FEATURES = `# Features

## Open

### F-01 · Data freshness
\`P1 · M · planned · after: none · flags: phase-0\`
Was: 0.3
- [x] Countdown to next scheduled fetch
- [x] Retry button per failed metal fetch - S *(done 2026-11-19: on the cards)*
- [ ] Not built yet

### F-02 · Security baseline
\`P0 · M · planned · after: none · flags: phase-0\`
Was: 0.6
- [x] **Transactional audit log** for product changes
  - [x] A Postgres \`audit\` table written in the same transaction
- [ ] Row-Level Security
  - [x] Raise the password minimum *(done 2026-10-25: now 10)*

## Done

- F-48 · Assistant SOP scope enforced (done 2026-12-19: PR #292)
- F-49 · A finished item with no date
`

// PR #1 is 2026-09-13, #9 is 2026-10-06 in the real table.
const ENTRIES: DoneDate[] = [
    { section: "0.3", match: "Countdown", pr: 1 },
    { section: "0.6", match: "Transactional audit log", pr: 9 },
]

const view = () => parseScopeFile("features", FEATURES)
const summary = (h: ReturnType<typeof buildHistory>) => h.items.map((i) => [i.sectionId, i.text, i.date, i.pr?.number ?? null, i.group.key, i.also])

describe("sectionsFromScope", () => {
    it("gives the same history as the old single file for sections that carry a Was line", () => {
        const fromOld = buildHistory(parseRoadmap(OLD), ENTRIES)
        const fromScope = buildHistory(sectionsFromScope(view()), ENTRIES).items.filter((i) => !i.sectionId.startsWith("F-"))
        expect(summary({ items: fromScope, undated: [] })).toEqual(summary(fromOld))
        expect(fromScope.length).toBe(4)
    })

    it("nests subtasks by depth and numbers tasks in order", () => {
        const section = sectionsFromScope(view()).find((s) => s.id === "0.6")!
        expect(section.tasks.map((t) => [t.line, t.checked, t.children.map((c) => c.text)])).toEqual([
            [0, true, ["A Postgres `audit` table written in the same transaction"]],
            [2, false, ["Raise the password minimum *(done 2026-10-25: now 10)*"]],
        ])
        expect(section.tasks[1]!.children[0]!.checked).toBe(true)
    })

    it("lists a finished item with a dated Done line, and skips one with no date", () => {
        const history = buildHistory(sectionsFromScope(view()), ENTRIES)
        const done = history.items.filter((i) => i.sectionId.startsWith("F-"))
        expect(done.map((i) => [i.sectionId, i.text, i.date, i.group.key])).toEqual([["F-48", "Assistant SOP scope enforced", "2026-12-19", "other"]])
        // The finished item's title is its own text, so the card heading is the bare ID, not "F-48 F-48".
        expect(done.map((i) => i.sectionTitle)).toEqual([""])
    })

    it("puts tasks that share a date in PR order, using the PR number their note names", () => {
        const section = (id: string, text: string): RoadmapSection => ({
            key: id, id, title: "", note: null, depends: null, priority: null, group: "features", headingLine: 0, body: "",
            tasks: [{ line: 0, checked: true, text, notes: [], children: [] }],
        })
        // The later PR comes first in file order, as an open item's subtask does ahead of the Done list.
        const history = buildHistory([section("F-57", "S1 Brand module *(done 2026-12-20: PR #306)*"), section("F-56", "Draft notes *(done 2026-12-20: PR #299, eval coverage #300)*")], [])
        expect(history.items.map((i) => i.sectionId)).toEqual(["F-56", "F-57"])
    })
})
