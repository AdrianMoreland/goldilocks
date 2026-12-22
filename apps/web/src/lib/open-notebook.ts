/** One window per browser, reused by name. */
const NOTEBOOK_WINDOW = "goldilocks-notebook"

/** Opens the Notebook in its own window, or brings it back. Call it from a click or a key press. */
export function openNotebook() {
    const url = `${import.meta.env.BASE_URL.replace(/\/$/, "")}/notebook`
    // Asked for without an address first: an open notebook is then only focused, never reloaded with unsaved text.
    const view = window.open("", NOTEBOOK_WINDOW, "popup,width=920,height=720")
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
