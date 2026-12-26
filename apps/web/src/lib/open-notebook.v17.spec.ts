// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest"
import { onNoteAsked } from "./notebook-note"
import { showNoteInNotebookWindow } from "./open-notebook"

const windowAt = (href: string) => ({ location: { href, replace: vi.fn() }, focus: vi.fn() })
const opening = (view: ReturnType<typeof windowAt> | null) => vi.spyOn(window, "open").mockReturnValue(view as unknown as Window)

afterEach(() => vi.restoreAllMocks())

describe("showing a note from Today", () => {
    it("loads the note into a window it has just opened", () => {
        const view = windowAt("about:blank")
        opening(view)
        expect(showNoteInNotebookWindow(42)).toBe(true)
        expect(view.location.replace).toHaveBeenCalledWith("/notebook?note=42")
    })

    it("never reloads an open Notebook: it focuses it and asks", async () => {
        const view = windowAt("http://localhost/notebook")
        opening(view)
        const asked = vi.fn()
        const stop = onNoteAsked(asked)
        showNoteInNotebookWindow(42)
        await vi.waitFor(() => expect(asked).toHaveBeenCalledWith(42))
        expect(view.location.replace).not.toHaveBeenCalled()
        expect(view.location.href).toBe("http://localhost/notebook")
        expect(view.focus).toHaveBeenCalled()
        stop()
    })

    it("says when the browser blocked the window", () => {
        opening(null)
        expect(showNoteInNotebookWindow(42)).toBe(false)
    })
})
