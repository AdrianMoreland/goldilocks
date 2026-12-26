/**
 * Where the Notebook is open in this browser (`preview.v13`), so one note is never being typed in two places. The
 * Notebook window says when it is there; a page that opens the Notebook beside itself tells the other tabs to shut
 * theirs. Nothing about a note is sent.
 */
type Message = "who" | "window-open" | "window-closed" | "panel-taken"

const CHANNEL = "goldilocks-notebook-presence"
const supported = () => typeof BroadcastChannel !== "undefined"

let channel: BroadcastChannel | null = null
let windowOpen = false
const takenOver = new Set<() => void>()

/** Starts listening, so it is known whether the window is open before the button is pressed. */
export function watchNotebook() {
    if (channel || !supported()) return channel
    channel = new BroadcastChannel(CHANNEL)
    channel.addEventListener("message", ({ data }: MessageEvent<Message>) => {
        if (data === "window-open") windowOpen = true
        if (data === "window-closed") windowOpen = false
        if (data === "window-open" || data === "panel-taken") takenOver.forEach((listener) => listener())
    })
    channel.postMessage("who" satisfies Message)
    return channel
}

export const isNotebookWindowOpen = () => windowOpen

/** Page side. `listener` is called when the Notebook is now open somewhere else. Returns the unsubscribe. */
export function onNotebookTakenOver(listener: () => void) {
    watchNotebook()
    takenOver.add(listener)
    return () => void takenOver.delete(listener)
}

export function claimNotebookPanel() {
    watchNotebook()?.postMessage("panel-taken" satisfies Message)
}

/** Window side: says it is open, for as long as it is. Returns the cleanup. */
export function announceNotebookWindow() {
    if (!supported()) return () => {}
    const own = new BroadcastChannel(CHANNEL)
    const say = (message: Message) => own.postMessage(message)
    own.addEventListener("message", ({ data }: MessageEvent<Message>) => {
        if (data === "who") say("window-open")
    })
    const closed = () => say("window-closed")
    const shown = () => say("window-open")
    window.addEventListener("pagehide", closed)
    window.addEventListener("pageshow", shown)
    say("window-open")
    return () => {
        window.removeEventListener("pagehide", closed)
        window.removeEventListener("pageshow", shown)
        closed()
        own.close()
    }
}
