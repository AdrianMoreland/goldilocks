// @vitest-environment jsdom
import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { MemoryRouter } from "react-router-dom"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { UserPreferencesSchema } from "@goldilocks/shared-types"
import { preview } from "@/config/features"
import { FirstDayTour, GIVE_UP_MS, SETTLE_MS } from "./first-day-tour"
import { TOUR_MARKERS, TOUR_STEPS } from "./tour-steps"

const state = vi.hoisted(() => ({
    seen: false,
    loaded: true,
    save: vi.fn(),
    openTools: vi.fn(),
    toggleOpen: vi.fn(),
    setActiveTab: vi.fn(),
}))
vi.mock("@/api/settings.api", () => ({
    useMyPreferences: () => ({ prefs: { tourSeen: state.seen }, loaded: state.loaded, save: state.save }),
}))
vi.mock("@/contexts/auth-context", () => ({ useAuth: () => ({ user: { id: "u1" } }) }))
vi.mock("@/contexts/docks-context", () => ({ useAssistantDock: () => ({ open: false }) }))
vi.mock("../../context/pricing-tools-context", () => ({
    usePricingTools: () => ({
        open: false,
        activeTab: "calculators",
        openTools: state.openTools,
        toggleOpen: state.toggleOpen,
        setActiveTab: state.setActiveTab,
    }),
}))

const show = (entry: string | { pathname: string; state: unknown } = "/dashboard", markers: readonly string[] = TOUR_MARKERS) =>
    render(
        <MemoryRouter initialEntries={[entry]}>
            {markers.map((marker) => (
                <button key={marker} data-tour={marker}>
                    {marker}
                </button>
            ))}
            <FirstDayTour ready />
        </MemoryRouter>,
    )
const click = (name: string) => fireEvent.click(screen.getByRole("button", { name }))
const title = () => screen.queryByRole("dialog")?.querySelector("h2")?.textContent
const outlines = () => document.querySelectorAll("[data-tour-outline]")

beforeEach(() => {
    state.seen = false
    state.loaded = true
    for (const fn of [state.save, state.openTools, state.toggleOpen, state.setActiveTab]) fn.mockClear()
    localStorage.clear()
    // jsdom lays nothing out: give every element a place on screen.
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue({
        top: 10, left: 10, bottom: 50, right: 90, width: 80, height: 40, x: 10, y: 10, toJSON: () => ({}),
    })
})
afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
    vi.useRealTimers()
})

describe("the offer", () => {
    it("is made to someone who has not seen the tour", () => {
        show()
        expect(screen.getByRole("region", { name: "Show me around" })).toBeTruthy()
    })

    it("waits for the settings, and is not made to someone who has seen it", () => {
        state.loaded = false
        show()
        expect(screen.queryByRole("region")).toBeNull()
        cleanup()
        state.loaded = true
        state.seen = true
        show()
        expect(screen.queryByRole("region")).toBeNull()
    })

    it("never returns after Skip, also while the account has not stored it", () => {
        show()
        click("Skip")
        expect(state.save).toHaveBeenCalledWith({ tourSeen: true })
        expect(screen.queryByRole("region")).toBeNull()
        cleanup()
        show()
        expect(screen.queryByRole("region")).toBeNull()
    })
})

describe("the steps", () => {
    it("are five, each outlining its marker, and end with Done", () => {
        show()
        click("Show me around")
        expect(TOUR_STEPS).toHaveLength(5)
        TOUR_STEPS.forEach((step, i) => {
            expect(title()).toBe(step.title)
            expect(screen.getByText(`Step ${i + 1} of 5`)).toBeTruthy()
            expect(outlines()).toHaveLength(step.targets.length)
            click(i === 4 ? "Done" : "Next")
        })
        expect(screen.queryByRole("dialog")).toBeNull()
    })

    it("opens the quote for its step only, and puts the panel back", () => {
        show({ pathname: "/dashboard", state: { startTour: true } })
        click("Next")
        click("Next")
        expect(state.openTools).not.toHaveBeenCalled()
        click("Next")
        expect(state.setActiveTab).toHaveBeenLastCalledWith("trade")
        expect(state.openTools).toHaveBeenCalledTimes(1)
        click("Next")
        expect(state.setActiveTab).toHaveBeenLastCalledWith("calculators")
        expect(state.toggleOpen).toHaveBeenCalledTimes(1)
    })

    it("starts from Help even for someone who has seen it, and Escape closes it", () => {
        state.seen = true
        show({ pathname: "/dashboard", state: { startTour: true } })
        expect(title()).toBe(TOUR_STEPS[0]!.title)
        fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" })
        expect(screen.queryByRole("dialog")).toBeNull()
    })

    it("passes over a step with nothing to point at, in the direction of travel", () => {
        vi.useFakeTimers()
        show({ pathname: "/dashboard", state: { startTour: true } }, TOUR_MARKERS.filter((m) => m !== "prices"))
        click("Next")
        act(() => void vi.advanceTimersByTime(GIVE_UP_MS + 200))
        expect(title()).toBe(TOUR_STEPS[2]!.title)
        click("Back")
        act(() => void vi.advanceTimersByTime(GIVE_UP_MS + 200))
        expect(title()).toBe(TOUR_STEPS[0]!.title)
    })
})

describe("scrolling to a step", () => {
    /** Records the marker of everything scrolled into view. */
    const watchScrolls = () => {
        const scrolled: (string | null)[] = []
        Element.prototype.scrollIntoView = function (this: Element) {
            scrolled.push(this.getAttribute("data-tour"))
        }
        return scrolled
    }
    /** At step 4 with the quote not drawn yet, as when the tools panel is still closed. */
    const toTotal = () => {
        vi.useFakeTimers()
        show({ pathname: "/dashboard", state: { startTour: true } }, TOUR_MARKERS.filter((m) => m !== "total"))
        for (let i = 0; i < 3; i++) click("Next")
    }
    afterEach(() => {
        delete (Element.prototype as Partial<Element>).scrollIntoView
        document.querySelectorAll("body > [data-tour]").forEach((el) => el.remove())
    })

    it("waits for the total while the panel opens, then brings it into view", () => {
        const scrolled = watchScrolls()
        toTotal()
        scrolled.length = 0
        act(() => void vi.advanceTimersByTime(SETTLE_MS / 2))
        expect(scrolled).toEqual([])
        const total = document.body.appendChild(document.createElement("div"))
        total.setAttribute("data-tour", "total")
        act(() => void vi.advanceTimersByTime(SETTLE_MS))
        expect(scrolled).toEqual(["total"])
    })

    it("settles for the panel's button when no total comes", () => {
        const scrolled = watchScrolls()
        toTotal()
        scrolled.length = 0
        act(() => void vi.advanceTimersByTime(SETTLE_MS * 2))
        expect(scrolled).toEqual(["tools-toggle"])
    })
})

describe("the words", () => {
    afterEach(() => {
        preview.v14 = false
    })

    it.each([
        [false, "SOP"],
        [true, "Help"],
    ])("name the menu entry as the menu does (v14 %s: %s)", (v14, name) => {
        preview.v14 = v14
        expect(TOUR_STEPS[4]!.text).toContain(`${name} is in the menu`)
    })
})

describe("the markers", () => {
    const FILES: Record<(typeof TOUR_MARKERS)[number], string> = {
        find: "app/dashboard/components/table/product-filter-bar.tsx",
        prices: "app/dashboard/components/table/product-table-body.tsx",
        add: "app/dashboard/components/table/add-to-quote.tsx",
        products: "app/dashboard/components/table/mobile-product-list.tsx",
        total: "app/dashboard/components/pricing-tools/trade-tab.tsx",
        "tools-toggle": "app/dashboard/page.tsx",
        tools: "components/shared-tools.tsx",
        help: "components/nav-main.tsx",
        menu: "components/site-header.tsx",
    }

    // Moving a screen part without its marker breaks a step: this says which one. e2e/tour.e2e.ts walks them on screen.
    it.each(TOUR_MARKERS)("%s is still on its element", (marker) => {
        const source = readFileSync(resolve(__dirname, "../../../..", FILES[marker]), "utf8")
        expect(source).toMatch(new RegExp(`data-tour=(\\{[^}]*)?"${marker}"`))
    })

    it("cover every step", () => {
        const used = new Set(TOUR_STEPS.flatMap((step) => step.targets.flat()))
        expect([...used].sort()).toEqual([...TOUR_MARKERS].sort())
    })
})

describe("the saved setting", () => {
    it("is off until the tour has been seen", () => {
        expect(UserPreferencesSchema.parse({}).tourSeen).toBe(false)
        expect(UserPreferencesSchema.parse({ tourSeen: true }).tourSeen).toBe(true)
    })
})
