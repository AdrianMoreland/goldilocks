import { describe, expect, it } from 'vitest'
import { readInviteHash } from './invite-link'

describe('readInviteHash', () => {
    it('reads the token from an invite link, also when it lands on the site root', () => {
        const hash = '#access_token=abc&expires_in=3600&refresh_token=r&token_type=bearer&type=invite'
        expect(readInviteHash(hash, '/auth/accept-invite')).toEqual({ token: 'abc' })
        expect(readInviteHash(hash, '/')).toEqual({ token: 'abc' })
    })

    it('reports a dead link only on the accept-invite page', () => {
        const hash = '#error=access_denied&error_code=otp_expired'
        expect(readInviteHash(hash, '/auth/accept-invite')).toEqual({ token: null })
        expect(readInviteHash(hash, '/auth/sign-in')).toBeUndefined()
    })

    it('leaves every other address alone', () => {
        expect(readInviteHash('', '/auth/sign-in')).toBeUndefined()
        expect(readInviteHash('#section-2', '/knowledge')).toBeUndefined()
        expect(readInviteHash('#access_token=abc&type=recovery', '/')).toBeUndefined()
    })
})
