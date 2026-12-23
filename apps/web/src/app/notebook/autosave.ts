export type SaveState = "saved" | "saving" | "failed"

export interface Autosave {
    /** Something changed: save shortly. */
    touch: () => void
    /** Save now if anything is waiting (leaving a note, the connection is back). */
    flush: () => void
    /** True while something typed has not reached the server. */
    pending: () => boolean
    /** Holds back what is waiting (the note is being deleted). */
    stop: () => void
    /** Saving goes on after all (the delete did not go through). */
    resume: () => void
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
            // Remembered also while stopped, so resume() saves what was typed meanwhile.
            dirty = true
            if (stopped) return
            if (!failed) onState("saving")
            schedule(delay)
        },
        flush: () => void run(),
        pending: () => !stopped && (dirty || running),
        stop: () => {
            stopped = true
            clearTimeout(timer)
        },
        resume: () => {
            stopped = false
            if (!dirty) return
            onState(failed ? "failed" : "saving")
            schedule(delay)
        },
    }
}
