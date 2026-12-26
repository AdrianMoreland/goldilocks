/**
 * Today (`preview.v17`) asking the open Notebook window to show one note. The window is not reloaded, so anything
 * being typed there stays. Only the note's number is sent.
 */
const CHANNEL = "goldilocks-notebook-note"
const supported = () => typeof BroadcastChannel !== "undefined"

export function askNotebookToShow(noteId: number) {
    if (!supported()) return
    const channel = new BroadcastChannel(CHANNEL)
    channel.postMessage(noteId)
    channel.close()
}

/** Notebook window side. Returns the unsubscribe. */
export function onNoteAsked(show: (noteId: number) => void): () => void {
    if (!supported()) return () => {}
    const channel = new BroadcastChannel(CHANNEL)
    channel.addEventListener("message", ({ data }: MessageEvent<unknown>) => {
        if (typeof data === "number" && Number.isInteger(data) && data > 0) show(data)
    })
    return () => channel.close()
}
