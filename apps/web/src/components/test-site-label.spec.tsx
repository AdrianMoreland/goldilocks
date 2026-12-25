// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest"
import { cleanup, render, screen } from "@testing-library/react"
import { preview } from "@/config/features"
import { TestSiteLabel } from "./test-site-label"

describe("TestSiteLabel", () => {
    afterEach(() => {
        preview.v00 = false
        cleanup()
    })

    it("shows nothing on the staff app", () => {
        const { container } = render(<TestSiteLabel />)
        expect(container.innerHTML).toBe("")
    })

    it("says the data is real on the test site", () => {
        preview.v00 = true
        render(<TestSiteLabel />)
        expect(screen.getByRole("note").textContent).toBe("Test site · real data")
    })
})
