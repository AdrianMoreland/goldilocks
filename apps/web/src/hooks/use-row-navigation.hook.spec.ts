import { describe, expect, it } from "vitest"
import { keepsOwnKeys } from "./use-row-navigation.hook"

/** A stand-in for a DOM element: `closest` answers for the selectors it, or a parent of it, matches. */
const element = (...matches: string[]) => ({ closest: (selector: string) => (matches.includes(selector) ? {} : null) }) as unknown as EventTarget

describe("keepsOwnKeys", () => {
    it("leaves Enter and Space to a marked button, or anything inside one", () => {
        expect(keepsOwnKeys(element("[data-own-keys]"))).toBe(true)
    })

    it("still ticks the focused row from anywhere else", () => {
        expect(keepsOwnKeys(element("button"))).toBe(false)
        expect(keepsOwnKeys(null)).toBe(false)
        expect(keepsOwnKeys({} as EventTarget)).toBe(false)
    })
})
