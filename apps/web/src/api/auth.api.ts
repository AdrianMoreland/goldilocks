import { useApiClient } from '@/api/api-client';
import { z } from 'zod';
import { LoginResponseSchema, SessionUserSchema, type AcceptInviteRequest, type LoginRequest, type UiSettings } from '@goldilocks/shared-types';

/** Auth - login + session lookup. Talks only to our own backend; the actual identity provider (Supabase, for now) is entirely hidden behind it. */
export function useAuthApi() {
    const client = useApiClient();

    return {
        login: (body: LoginRequest) => client.post('/auth/login', body, LoginResponseSchema),
        // Quiet: the page shows the failure itself, and nothing about this request goes to the error log.
        acceptInvite: (body: AcceptInviteRequest) => client.post('/auth/accept-invite', body, LoginResponseSchema, { quiet: true }),
        me: () => client.get('/auth/me', SessionUserSchema),
        /** Saves the look the signed-in person chose on their account (204, no body). */
        saveUiSettings: (body: UiSettings) => client.put('/auth/me/ui-settings', body, z.unknown()),
    };
}
