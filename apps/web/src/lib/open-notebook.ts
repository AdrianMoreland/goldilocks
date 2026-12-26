import { askNotebookToShow } from "./notebook-note"

/** One window per browser, reused by name. */
const NOTEBOOK_WINDOW = "goldilocks-notebook"
const FEATURES = "popup,width=920,height=720"

const notebookUrl = () => `${import.meta.env.BASE_URL.replace(/\/$/, "")}/notebook`

/** Set by the page that can show the Notebook beside itself (`preview.v13`); answers false to leave it to the window. */
let beside: (() => boolean) | null = null

export function setNotebookBesideOpener(open: () => boolean) {
    beside = open
    return () => {
        if (beside === open) beside = null
    }
}

/** Opens the Notebook where this person has it: beside the page, or in its own window. Call it from a click or a key press. */
export function openNotebook() {
    if (beside?.()) return
    openNotebookWindow()
}

/** Opens the Notebook in its own window, or brings it back. */
export function openNotebookWindow() {
    const url = notebookUrl()
    // Asked for without an address first: an open notebook is then only focused, never reloaded with unsaved text.
    const view = window.open("", NOTEBOOK_WINDOW, FEATURES)
    if (!view) {
        window.open(url, NOTEBOOK_WINDOW)
        return
    }
    try {
        if (view.location.href === "about:blank") view.location.replace(url)
    } catch {
        // The window was taken to another site: bring it back.
        view.location.href = url
    }
    view.focus()
}

/**
 * Shows one note in the Notebook window (`preview.v17`). A window that is already open is only focused and asked,
 * never reloaded. False when the browser blocked the window. Call it from a click.
 */
export function showNoteInNotebookWindow(noteId: number): boolean {
    const view = window.open("", NOTEBOOK_WINDOW, FEATURES)
    if (!view) return false
    const url = `${notebookUrl()}?note=${noteId}`
    try {
        if (view.location.href === "about:blank") view.location.replace(url)
        else askNotebookToShow(noteId)
    } catch {
        // The window was taken to another site: bring it back.
        view.location.href = url
    }
    view.focus()
    return true
}

/**
 * For "Pop out": the window has to be asked for during the click, but may only load the note once it is saved. Null when
 * the browser blocked it. `show` loads the note; `cancel` closes a window that was opened for nothing.
 */
export function reserveNotebookWindow(): { show: (noteId: number | null) => void; cancel: () => void } | null {
    const view = window.open("", NOTEBOOK_WINDOW, FEATURES)
    if (!view) return null
    const blank = () => {
        try {
            return view.location.href === "about:blank"
        } catch {
            return false
        }
    }
    return {
        show: (noteId) => {
            view.location.replace(noteId === null ? notebookUrl() : `${notebookUrl()}?note=${noteId}`)
            view.focus()
        },
        cancel: () => {
            if (blank()) view.close()
        },
    }
}
