import { renderToString } from "react-dom/server"
import { beforeEach, describe, expect, it, vi } from "vitest"
import type { PermissionKey } from "@goldilocks/shared-types"
import { MemoryRouter } from "react-router-dom"
import { AnswerRatings, AnswerRatingsView } from "./answer-ratings"

let held: PermissionKey[] = []
const useTab = vi.fn((_tab: string, _preset: string) => ({ isPending: false, isError: false, data: { feedback: { helpful: 9, notHelpful: 3, since: "2026-12-05" } } }))
vi.mock("@/api/permissions.api", () => ({ useMyPermissions: () => ({ can: (k: PermissionKey) => held.includes(k) }) }))
vi.mock("../tabs/use-tab", () => ({ useAnalyticsTab: (tab: string, preset: string) => useTab(tab, preset) }))

const text = (node: React.ReactNode) => renderToString(<MemoryRouter>{node}</MemoryRouter>).replaceAll("<!-- -->", "")

describe("AnswerRatings", () => {
    beforeEach(() => {
        held = []
        useTab.mockClear()
    })

    it("shows nothing, and asks for nothing, without the assistant usage permission", () => {
        held = ["page.analytics", "page.assistant"]
        expect(text(<AnswerRatings preset="90d" />)).toBe("")
        expect(useTab).not.toHaveBeenCalled()
    })

    it("shows the counts for the page's range, with a link for someone who may open the Assistant", () => {
        held = ["assistant.usage", "page.assistant"]
        const out = text(<AnswerRatings preset="90d" />)
        expect(useTab).toHaveBeenCalledWith("chatbot", "90d")
        expect(out).toContain("Assistant answer ratings")
        expect(out).toContain("75%")
        expect(out).toContain("/assistant?tab=usage")
    })

    it("leaves the link out without the Assistant page", () => {
        held = ["assistant.usage"]
        expect(text(<AnswerRatings preset="90d" />)).not.toContain("/assistant?tab=usage")
    })
})

describe("AnswerRatingsView", () => {
    it("tells no ratings ever from none in the range", () => {
        expect(text(<AnswerRatingsView feedback={{ helpful: 0, notHelpful: 0, since: null }} />)).toContain("No answers have been rated yet.")
        expect(text(<AnswerRatingsView feedback={{ helpful: 0, notHelpful: 0, since: "2026-12-05" }} />)).toContain("No ratings in this range.")
    })
})
