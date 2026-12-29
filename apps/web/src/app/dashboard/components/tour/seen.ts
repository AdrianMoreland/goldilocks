/** Kept on this browser too, so a skipped tour stays skipped even while the account's setting cannot be saved. */
const key = (userId: string) => `tour-seen:${userId}`

export function seenHere(userId: string): boolean {
    try {
        return localStorage.getItem(key(userId)) !== null
    } catch {
        return false
    }
}

export function rememberSeen(userId: string): void {
    try {
        localStorage.setItem(key(userId), "1")
    } catch {
        // Storage blocked: the account's setting still holds it.
    }
}
