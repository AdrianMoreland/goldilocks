/**
 * The emailed invite link. The provider verifies it and then opens the app with the token in the address's
 * fragment (#access_token=...&type=invite), or with #error=... when the link has expired or was already used.
 */

const TOKEN_KEY = 'inviteToken'
export const ACCEPT_INVITE_PATH = '/auth/accept-invite'

// Kept in the tab too, so a reload (common on a phone) does not lose a link that only works once.
let token: string | null = null

export const inviteToken = {
    get(): string | null {
        if (token) return token
        try {
            return sessionStorage.getItem(TOKEN_KEY)
        } catch {
            return null
        }
    },
    set(value: string | null) {
        token = value
        try {
            if (value) sessionStorage.setItem(TOKEN_KEY, value)
            else sessionStorage.removeItem(TOKEN_KEY)
        } catch {
            // Storage blocked: the token lasts until the page is reloaded.
        }
    },
}

/**
 * What an address says about an invite: its token, `null` token for a dead link, or `undefined` when this is
 * not an invite. A token counts on any page (the provider may land on the site root); an error only on ours.
 */
export function readInviteHash(hash: string, pathname: string): { token: string | null } | undefined {
    const params = new URLSearchParams(hash.replace(/^#/, ''))
    const access = params.get('access_token')
    if (access && params.get('type') === 'invite') return { token: access }
    if (params.has('error') && pathname.endsWith(ACCEPT_INVITE_PATH)) return { token: null }
    return undefined
}

/** Takes the token out of the address before the app renders, so it stays out of history and analytics. */
export function captureInviteLink(): void {
    const found = readInviteHash(window.location.hash, window.location.pathname)
    if (!found) return
    inviteToken.set(found.token)
    window.history.replaceState(null, '', `${import.meta.env.VITE_BASENAME || ''}${ACCEPT_INVITE_PATH}`)
}
