import { describe, expect, it } from "vitest"
import { parseRoadmap } from "@goldilocks/shared-types"
import { buildHistory, cleanTaskText, groupOf } from "./history-model"
import type { DoneDate } from "./done-dates"
import { toCommits } from "./to-commits"

const ROADMAP = `# Roadmap

# PHASE 0 - Harden

## 0.3 Data freshness 🟠

- [x] Countdown to next scheduled fetch
- [x] Retry button per failed metal fetch - S *(done 2026-11-19: on the cards)*
- [ ] Not built yet

## 0.6 Security baseline 🔴

- [x] 🔴 **Helmet security headers** - S *(\`helmet()\`)*
- [x] **Transactional audit log** for product changes
  - [x] A Postgres \`audit\` table written in the same transaction
  - [x] Close a gap found later
- [ ] Row-Level Security
  - [x] Raise the password minimum *(done 2026-10-25: now 10)*
- [x] Something nobody dated

## 1.21 Serial trace 🟠

- [x] Slice 1: BC history import *(live 2026-11-12)*
`

// PR numbers from the real table: #1 (2026-09-13), #7 (2026-10-02), #9 (2026-10-06), #30 (2026-10-25).
const ENTRIES: DoneDate[] = [
    { section: "0.3", match: "Countdown", pr: 1 },
    { section: "0.6", match: "Helmet", pr: 7 },
    { section: "0.6", match: "Transactional audit log", pr: 9 },
    { section: "0.6", match: "Close a gap", pr: 30 },
]

const history = buildHistory(parseRoadmap(ROADMAP), ENTRIES)
const byText = (start: string) => history.items.find((i) => i.text.startsWith(start))

describe("buildHistory", () => {
    it("dates a task from its PR entry, then from a done or live note", () => {
        expect(byText("Countdown")).toMatchObject({ basis: "pr", pr: { number: 1 }, date: expect.stringMatching(/^2026-09-13T/) })
        expect(byText("Retry button")).toMatchObject({ basis: "note", pr: null, date: "2026-11-19" })
        expect(byText("Slice 1")).toMatchObject({ basis: "note", date: "2026-11-12" })
    })

    it("folds a subtask with no date of its own into its parent", () => {
        expect(byText("Transactional audit log")?.also).toEqual(["A Postgres audit table written in the same transaction"])
    })

    it("gives a subtask from another PR its own row", () => {
        expect(byText("Close a gap")).toMatchObject({ pr: { number: 30 } })
    })

    it("keeps a finished subtask of an open task, and lists tasks with no date", () => {
        expect(byText("Raise the password minimum")).toMatchObject({ basis: "note", date: "2026-10-25" })
        expect(history.undated).toEqual([{ sectionId: "0.6", text: "Something nobody dated" }])
        expect(history.items.some((i) => i.text === "Not built yet")).toBe(false)
    })

    it("sorts oldest first", () => {
        const dates = history.items.map((i) => i.date.slice(0, 10))
        expect(dates).toEqual([...dates].sort())
        expect(history.items[0]?.text).toBe("Countdown to next scheduled fetch")
    })

    it("puts each section in its feature group", () => {
        expect(groupOf("0.3").key).toBe("dashboard")
        expect(groupOf("1.21").key).toBe("stock")
        expect(groupOf("2.4").key).toBe("site")
        expect(groupOf("9.9").key).toBe("other")
    })
})

describe("cleanTaskText", () => {
    it("drops notes, bold, code marks, priority emoji and the effort", () => {
        expect(cleanTaskText("🔴 **Helmet security headers** - S *(`helmet()`)*")).toBe("Helmet security headers")
        expect(cleanTaskText("**Dead `/auth/refresh` call** - S. The web app POSTs")).toBe("Dead /auth/refresh call")
        expect(cleanTaskText("CORS from `FRONTEND_URL` env")).toBe("CORS from FRONTEND_URL env")
    })
})

describe("toCommits", () => {
    const commits = toCommits(history.items, "oldest")

    it("gives each feature one lane after the trunk and links each task to the feature's previous one", () => {
        const security = commits.filter((c) => c.tone === groupOf("0.6").tone)
        expect(new Set(security.map((c) => c.lane)).size).toBe(1)
        expect(security[0]?.lane).toBeGreaterThan(0)
        expect(security[0]?.parents).toEqual([])
        expect(security[1]?.parents).toEqual([security[0]?.sha])
    })

    it("marks the newest task of each feature with the feature's branch", () => {
        const heads = commits.filter((c) => c.refs?.length)
        expect(heads.map((c) => c.refs?.[0]?.name).sort()).toEqual(["dashboard", "security", "stock"])
    })

    it("reverses for newest first without changing the links", () => {
        const newest = toCommits(history.items, "newest")
        expect(newest.map((c) => c.sha)).toEqual([...commits].reverse().map((c) => c.sha))
    })
})
