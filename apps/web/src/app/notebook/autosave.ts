export type SaveState = "saved" | "saving" | "failed"

export interface Autosave {
    /** Something changed: save shortly. */
    touch: () => void
    /** Save now if anything is waiting (leaving a note, the connection is back). */
    flush: () => void
    /** True while something typed has not reached the server. */
    pending: () => boolean
    /** Drops what is waiting (the note was deleted). */
    stop: () => void
}

/**
 * Saves one note at a time: never two requests at once (a second one would make a second note or double its to-dos),
 * and a failed save is tried again until it goes through. Holds nothing but timers; nothing reaches browser storage.
 */
export function createAutosave(
    save: () => Promise<void>,
    onState: (state: SaveState) => void,
    { delay = 700, retryDelay = 5000 } = {},
): Autosave {
    let timer: ReturnType<typeof setTimeout> | undefined
    let dirty = false
    let running = false
    let failed = false
    let stopped = false

    const schedule = (ms: number) => {
        clearTimeout(timer)
        timer = setTimeout(run, ms)
    }

    async function run() {
        clearTimeout(timer)
        if (running || stopped || !dirty) return
        running = true
        dirty = false
        try {
            await save()
            failed = false
        } catch {
            failed = true
            dirty = true
        }
        running = false
        if (stopped) return
        // "Not saved" stays up until a save succeeds, also while it is being retried.
        onState(failed ? "failed" : dirty ? "saving" : "saved")
        if (dirty) schedule(failed ? retryDelay : delay)
    }

    return {
        touch: () => {
            if (stopped) return
            dirty = true
            if (!failed) onState("saving")
            schedule(delay)
        },
        flush: () => void run(),
        pending: () => !stopped && (dirty || running),
        stop: () => {
            stopped = true
            clearTimeout(timer)
        },
    }
}
