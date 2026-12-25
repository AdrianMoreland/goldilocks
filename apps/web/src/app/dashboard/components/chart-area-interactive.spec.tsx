// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { ChartAreaInteractive } from "./chart-area-interactive"

const saved = vi.hoisted(() => ({ values: {} as Record<string, string> }))
vi.mock("@/hooks/use-user-preference.hook", () => ({
    useUserPreference: (key: string, fallback: string) => [saved.values[key] ?? fallback, () => {}],
}))

const old = [{ metalType: "GOLD" as const, priceEur: 1000, timestamp: "2001-01-01T00:00:00.000Z" }]

describe("chart empty states", () => {
    afterEach(() => {
        cleanup()
        saved.values = {}
    })

    it("says so when the range holds no prices, in performance mode too", () => {
        saved.values = { "chart-display": "performance" }
        render(<ChartAreaInteractive data={old as never} selectedMetal="GOLD" />)
        expect(screen.getByText("No price history in this range.")).toBeTruthy()
    })

    it("asks for a metal when none is selected", () => {
        render(<ChartAreaInteractive data={old as never} selectedMetal={null} />)
        expect(screen.getByText(/Pick a metal card/)).toBeTruthy()
    })
})
