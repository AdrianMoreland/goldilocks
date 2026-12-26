import * as React from "react"
import { useAuth } from "@/contexts/auth-context"
import { userStateKey } from "@/hooks/use-user-preference.hook"

export type NotebookPlace = "window" | "beside"

const listeners = new Set<() => void>()
const subscribe = (listener: () => void) => {
    listeners.add(listener)
    window.addEventListener("storage", listener)
    return () => {
        listeners.delete(listener)
        window.removeEventListener("storage", listener)
    }
}

const read = (key: string): NotebookPlace => {
    try {
        return localStorage.getItem(key) === '"beside"' ? "beside" : "window"
    } catch {
        return "window"
    }
}

/**
 * Where this person has the Notebook (`preview.v13`), remembered on this browser; its own window unless they chose
 * otherwise. Shared by everyone who reads it, so a change in Settings counts at once.
 */
export function useNotebookPlace(): [NotebookPlace, (place: NotebookPlace) => void] {
    const { user } = useAuth()
    const key = userStateKey(user?.id, "notebook-place")
    const place = React.useSyncExternalStore(subscribe, () => read(key))
    const set = React.useCallback(
        (next: NotebookPlace) => {
            try {
                localStorage.setItem(key, JSON.stringify(next))
            } catch {
                // Private browsing or a full quota: the choice cannot be kept.
            }
            listeners.forEach((listener) => listener())
        },
        [key],
    )
    return [place, set]
}
