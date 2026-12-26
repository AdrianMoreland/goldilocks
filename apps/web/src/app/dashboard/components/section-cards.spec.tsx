// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { TooltipProvider } from "@/components/ui/tooltip"
import type { MetalCardData } from "../schemas/card-data.schema"
import { SectionCards } from "./section-cards"

const card = (isCustomPrice: boolean) =>
    ({ metal: "GOLD", price: 2000, marketPrice: 2000, isCustomPrice, freshness: "fresh", showChange: false }) as MetalCardData

function show(isCustomPrice: boolean) {
    const calls = { onClick: vi.fn(), onFreeze: vi.fn(), onClearOverride: vi.fn() }
    render(<TooltipProvider><SectionCards data={card(isCustomPrice)} {...calls} /></TooltipProvider>)
    return calls
}

describe("the freeze button on a metal card", () => {
    afterEach(cleanup)

    it("says Freeze in words and freezes without picking the metal", () => {
        const calls = show(false)
        const button = screen.getByRole("button", { name: "Freeze gold price" })
        expect(button.textContent).toBe("Freeze")
        fireEvent.click(button)
        expect(calls.onFreeze).toHaveBeenCalledOnce()
        expect(calls.onClick).not.toHaveBeenCalled()
    })

    it("says Frozen · resume once, and resumes", () => {
        const calls = show(true)
        const button = screen.getByRole("button", { name: "Frozen · resume live gold price" })
        expect(screen.getAllByText(/Frozen/)).toEqual([button])
        fireEvent.click(button)
        expect(calls.onClearOverride).toHaveBeenCalledOnce()
    })
})
