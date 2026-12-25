import { describe, expect, it } from "vitest"
import { PREVIEW_CARDS, parsePreviewFeatures, preview } from "./features"

const on = (value: string | undefined) => {
  const parsed = parsePreviewFeatures(value)
  return PREVIEW_CARDS.filter((card) => parsed[card])
}

describe("preview switches", () => {
  it("shows nothing when the variable is not set, which is the staff app", () => {
    expect(on(undefined)).toEqual([])
    expect(on("")).toEqual([])
    expect(Object.values(preview).some(Boolean)).toBe(false)
  })

  it("turns on only the cards that are named, however they are typed", () => {
    expect(on("v01, V09 ,v20")).toEqual(["v01", "v09", "v20"])
  })

  it("ignores names it does not know", () => {
    expect(on("true")).toEqual([])
    expect(on("v1,v99,v02")).toEqual(["v02"])
  })
})
