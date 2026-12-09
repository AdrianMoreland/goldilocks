import { renderToString } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"
import type { AiUnansweredReport } from "@goldilocks/shared-types"
import { UnansweredReportView } from "./unanswered-report"

vi.mock("@/api/ai.api", () => ({ useAiApi: () => ({}) }))
vi.mock("@/contexts/auth-context", () => ({ useAuth: () => ({ user: null }) }))

const report: AiUnansweredReport = {
    items: [
        { id: 3, createdAt: "2026-12-08T09:00:00.000Z", status: "refused", mode: "procedures", question: "Is [customer] VAT free?", length: null },
        { id: 2, createdAt: "2026-12-08T08:00:00.000Z", status: "uncited", mode: "email", question: null, length: 412 },
    ],
    page: 1,
    pageSize: 20,
    total: 2,
    weeks: [{ week: "2026-W50", weekStart: "2026-12-07", refused: 1, uncited: 1 }],
}

const html = (props: Partial<Parameters<typeof UnansweredReportView>[0]> = {}) =>
    renderToString(<UnansweredReportView report={report} loading={false} failed={false} filter="all" onFilter={() => {}} onPage={() => {}} onRetry={() => {}} {...props} />).replaceAll("<!-- -->", "")

describe("UnansweredReportView", () => {
    it("shows the scrubbed question for procedures and only mode and length for email", () => {
        const out = html()
        expect(out).toContain("Is [customer] VAT free?")
        expect(out).toContain("Email reply")
        expect(out).toContain("412 characters")
    })

    it("lists the weekly counts", () => {
        const out = html()
        expect(out).toContain("2026-W50")
        expect(out).toContain("1 refused, 1 uncited")
    })

    it("shows an error with a retry, and an empty state", () => {
        expect(html({ report: undefined, failed: true })).toContain("Could not load the report.")
        expect(html({ report: { ...report, items: [], total: 0 } })).toContain("Nothing unanswered")
    })
})
