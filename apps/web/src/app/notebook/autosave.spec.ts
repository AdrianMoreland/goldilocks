import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { createAutosave, type SaveState } from "./autosave"

describe("createAutosave", () => {
    beforeEach(() => vi.useFakeTimers())
    afterEach(() => vi.useRealTimers())

    it("saves once after typing stops", async () => {
        const save = vi.fn(async () => {})
        const states: SaveState[] = []
        const auto = createAutosave(save, (s) => states.push(s))
        auto.touch()
        auto.touch()
        await vi.advanceTimersByTimeAsync(700)
        expect(save).toHaveBeenCalledTimes(1)
        expect(states.at(-1)).toBe("saved")
        expect(auto.pending()).toBe(false)
    })

    it("says not saved and retries until it goes through", async () => {
        const save = vi.fn().mockRejectedValueOnce(new Error("offline")).mockResolvedValue(undefined)
        const states: SaveState[] = []
        const auto = createAutosave(save, (s) => states.push(s))
        auto.touch()
        await vi.advanceTimersByTimeAsync(700)
        expect(states.at(-1)).toBe("failed")
        expect(auto.pending()).toBe(true)
        await vi.advanceTimersByTimeAsync(5000)
        expect(save).toHaveBeenCalledTimes(2)
        expect(states.at(-1)).toBe("saved")
    })

    it("never runs two saves at once", async () => {
        let release = () => {}
        const save = vi.fn(() => new Promise<void>((resolve) => (release = resolve)))
        const auto = createAutosave(save, () => {})
        auto.touch()
        await vi.advanceTimersByTimeAsync(700)
        auto.touch()
        await vi.advanceTimersByTimeAsync(700)
        expect(save).toHaveBeenCalledTimes(1)
        release()
        await vi.advanceTimersByTimeAsync(700)
        expect(save).toHaveBeenCalledTimes(2)
    })

    it("saves what was typed while stopped once resumed", async () => {
        const save = vi.fn(async () => {})
        const auto = createAutosave(save, () => {})
        auto.stop()
        auto.touch()
        await vi.advanceTimersByTimeAsync(10_000)
        expect(save).not.toHaveBeenCalled()
        auto.resume()
        await vi.advanceTimersByTimeAsync(700)
        expect(save).toHaveBeenCalledTimes(1)
    })

    it("stops", async () => {
        const save = vi.fn(async () => {})
        const auto = createAutosave(save, () => {})
        auto.touch()
        auto.stop()
        await vi.advanceTimersByTimeAsync(10_000)
        expect(save).not.toHaveBeenCalled()
    })
})
