import { readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"
import { renderToString } from "react-dom/server"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { capabilitiesFor, type BranchRegion, type PermissionKey } from "@goldilocks/shared-types"

// F-47: every place the web app offers the assistant follows one rule (useAssistantAccess, which calls the same
// assistantAccess() the API enforces). These tests render each entry point for the agreed matrix (D-24, D-25). The API
// tests (route-auth.spec.ts, ai.controller.spec.ts) prove the server refuses the same cases when called directly.

const state = vi.hoisted(() => ({
    region: null as BranchRegion | null,
    admin: false,
    held: [] as PermissionKey[],
}))

vi.mock("@/contexts/auth-context", () => ({
    useAuth: () => ({ capabilities: capabilitiesFor({ branchRegion: state.region, admin: state.admin }), isAdmin: state.admin, user: null }),
}))
vi.mock("@/api/permissions.api", () => ({
    // Same shape as the real hook: an admin holds every permission.
    useMyPermissions: () => ({ can: (key: PermissionKey) => state.admin || state.held.includes(key) }),
}))
vi.mock("@/contexts/docks-context", () => ({
    useAssistantDock: () => ({ open: true, toggle: () => {}, close: () => {}, context: null, clearContext: () => {}, askAbout: () => {} }),
}))
vi.mock("@/hooks/use-ai-assistant.hook", () => ({
    useAiAssistant: () => ({ exchanges: [], pending: false, status: { enabled: true }, statusError: null, send: async () => {}, clear: () => {} }),
}))
vi.mock("@/hooks/use-knowledge.hook", () => ({ useKnowledgeLibrary: () => ({ library: [] }) }))
vi.mock("@/components/docked-panel", () => ({
    RIGHT_PANEL_WIDTH: "384px",
    DockedPanel: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}))
vi.mock("@/components/layouts/base-layout", () => ({
    BaseLayout: ({ children, headerActions }: { children: React.ReactNode; headerActions?: () => React.ReactNode }) => (
        <div>
            <header>{headerActions?.()}</header>
            {children}
        </div>
    ),
}))
vi.mock("@/app/assistant/unanswered-report", () => ({ UnansweredReport: () => null }))
vi.mock("@/app/admin/components/assistant/reply-style-editor", () => ({ ReplyStyleEditor: () => null }))

const { AssistantDock, AssistantToggle } = await import("./assistant-panel")
const { KnowledgeLayout } = await import("./knowledge-layout")
const { AskCard } = await import("./ask-card")
const { ChatOrNotice } = await import("@/app/assistant/assistant-page")

const html = (node: React.ReactElement) => renderToString(node).replaceAll("<!-- -->", "")

type Who = { name: string; region: BranchRegion | null; admin?: boolean; held: PermissionKey[]; ask: boolean; draft: boolean }

/** The agreed matrix, as each person's held keys come from their role preset (plus any personal grant). */
const PEOPLE: Who[] = [
    { name: "Irish Sales", region: "IE", held: ["assistant.use", "assistant.draft"], ask: true, draft: true },
    { name: "Manager with no branch (treated as Ireland)", region: null, held: ["assistant.use", "assistant.draft"], ask: true, draft: true },
    { name: "Irish Accounting", region: "IE", held: ["assistant.use"], ask: true, draft: false },
    { name: "Irish Auditor", region: "IE", held: ["assistant.use"], ask: true, draft: false },
    { name: "Accounting with a drafting grant", region: "IE", held: ["assistant.use", "assistant.draft"], ask: true, draft: true },
    { name: "UK Sales", region: "UK", held: ["assistant.use", "assistant.draft"], ask: false, draft: false },
    { name: "Spanish Sales", region: "ES", held: ["assistant.use", "assistant.draft"], ask: false, draft: false },
    { name: "Irish Sales with assistant.use removed", region: "IE", held: ["assistant.draft"], ask: false, draft: false },
    { name: "Admin at a UK desk", region: "UK", admin: true, held: [], ask: true, draft: true },
]

const TOGGLE = "Ask the assistant"
const DRAFT_BLURB = "get a reply drafted"

describe.each(PEOPLE)("$name", (who) => {
    beforeEach(() => {
        state.region = who.region
        state.admin = who.admin ?? false
        state.held = who.held
    })

    it(`Knowledge Center: ${who.ask ? "shows" : "hides"} the Ask button and the panel`, () => {
        const out = html(
            <KnowledgeLayout>
                <p>library</p>
            </KnowledgeLayout>,
        )
        expect(out.includes(TOGGLE)).toBe(who.ask)
        expect(out.includes("Ask how the desk does something")).toBe(who.ask)
        expect(out).toContain("library")
    })

    it(`Article page: ${who.ask ? "shows" : "hides"} the "Ask about this procedure" card`, () => {
        expect(html(<AskCard slug="pricing" title="Pricing" />).includes("Ask about this procedure")).toBe(who.ask)
    })

    it(`Dashboard: the toggle and panel it renders are ${who.ask ? "shown" : "hidden"}`, () => {
        expect(html(<AssistantToggle />).includes(TOGGLE)).toBe(who.ask)
        expect(html(<AssistantDock />) === "").toBe(!who.ask)
    })

    it(`Dashboard and Knowledge panel: draft modes are ${who.draft ? "offered" : "not offered"}`, () => {
        const out = html(<AssistantDock />)
        expect(out.includes(DRAFT_BLURB)).toBe(who.draft)
        expect(out.includes("WhatsApp")).toBe(who.draft)
    })

    it(`Assistant page: ${who.ask ? (who.draft ? "chat with every mode" : "chat with procedures only") : "a no-access notice"}`, () => {
        const out = html(<ChatOrNotice />)
        expect(out.includes("have access to ask the assistant")).toBe(!who.ask)
        expect(out.includes("Procedures")).toBe(who.ask)
        expect(out.includes("Email reply")).toBe(who.draft)
        expect(out.includes("WhatsApp reply")).toBe(who.draft)
    })
})

describe("dashboard wiring", () => {
    // The dashboard renders the panel without a check of its own, so it must use the guarded components above.
    it("offers the assistant only through the guarded AssistantToggle and AssistantDock", () => {
        const source = readFileSync(fileURLToPath(new URL("../../dashboard/page.tsx", import.meta.url)), "utf8")
        expect(source).toMatch(/import \{\s*AssistantDock,\s*AssistantToggle\s*\} from '\.\.\/knowledge\/components\/assistant-panel'/)
        expect(source).not.toMatch(/capabilities\.assistant|pricingWorkbook.*Assistant/)
    })
})
