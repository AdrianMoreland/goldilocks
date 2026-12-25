// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { MemoryRouter } from "react-router-dom"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { preview } from "@/config/features"
import { JargonList, WithJargon } from "./jargon-help"

const state = vi.hoisted(() => ({ slugs: new Map<string, unknown>(), user: null as unknown }))
vi.mock("@/contexts/auth-context", () => ({ useAuth: () => ({ user: state.user }) }))
vi.mock("@/hooks/use-knowledge.hook", () => ({ useKnowledgeLibrary: () => ({ library: { bySlug: state.slugs } }) }))

const onParent = vi.fn()
const show = () =>
    render(
        <MemoryRouter>
            <div onClick={onParent} onKeyDown={onParent}>
                <WithJargon word="Spot">
                    <span>Spot</span>
                </WithJargon>
                <WithJargon word="Premium">
                    <span>Premium (%)</span>
                </WithJargon>
                <JargonList />
            </div>
        </MemoryRouter>,
    )
const trigger = () => screen.getAllByRole("button", { name: "What does Spot mean?" })[0]

beforeEach(() => {
    state.slugs = new Map([["pricing", {}]])
    state.user = { admin: false, branch: { region: "IE" } }
    onParent.mockClear()
})
afterEach(() => {
    cleanup()
    preview.v07 = false
})

describe("jargon help switched off", () => {
    it("leaves only the label, with no buttons or word list", () => {
        const { container } = show()
        expect(screen.queryByRole("button")).toBeNull()
        expect(screen.queryByText("Words used on the desk")).toBeNull()
        expect(container.firstElementChild?.innerHTML).toBe("<span>Spot</span><span>Premium (%)</span>")
    })
})

describe("jargon help switched on", () => {
    beforeEach(() => {
        preview.v07 = true
    })

    it("opens on click with a sentence, an example and the procedure, and closes with Esc", async () => {
        show()
        expect(screen.queryByRole("dialog")).toBeNull()
        fireEvent.click(trigger())
        expect(screen.getByRole("dialog").textContent).toContain("The live market price of the metal itself")
        expect(screen.getByRole("dialog").textContent).toContain("Example:")
        expect(screen.getByRole("link", { name: "Read the procedure" }).getAttribute("href")).toBe("/knowledge/articles/pricing#spot-price")
        fireEvent.keyDown(document.activeElement!, { key: "Escape" })
        await vi.waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    })

    it("offers no link to a procedure the person cannot read", () => {
        state.slugs = new Map()
        show()
        fireEvent.click(trigger())
        expect(screen.queryByRole("link")).toBeNull()
    })

    it("does not pass its click or Enter on to what it sits in", () => {
        show()
        fireEvent.keyDown(trigger(), { key: "Enter" })
        fireEvent.click(trigger())
        fireEvent.click(screen.getByRole("dialog"))
        expect(onParent).not.toHaveBeenCalled()
    })

    it("shows nothing to a UK user, whose rules these are not", () => {
        state.user = { admin: false, branch: { region: "UK" } }
        const { container } = show()
        expect(screen.queryByRole("button")).toBeNull()
        expect(screen.queryByText("Words used on the desk")).toBeNull()
        expect(container.firstElementChild?.innerHTML).toBe("<span>Spot</span><span>Premium (%)</span>")
    })

    it("lists all ten words", () => {
        show()
        expect(screen.getAllByRole("listitem")).toHaveLength(10)
    })
})
