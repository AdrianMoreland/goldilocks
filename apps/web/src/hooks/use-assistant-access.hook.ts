import { useMemo } from 'react';
import { assistantAccess, type AssistantAccess } from '@goldilocks/shared-types';
import { useMyPermissions } from '@/api/permissions.api';
import { useAuth } from '@/contexts/auth-context';

/**
 * What this person may do with the assistant: the same rule the API enforces (assistantAccess() in shared-types), from
 * their branch and their permissions. Every place that offers the assistant reads this, so the Assistant page, the
 * Knowledge Center panel, the article "Ask" card and the dashboard panel never disagree with the server. Hiding is a
 * courtesy; the API refuses whatever is not allowed.
 */
export function useAssistantAccess(): AssistantAccess {
    const { capabilities } = useAuth();
    const { can } = useMyPermissions();
    return useMemo(() => assistantAccess(capabilities, can), [capabilities, can]);
}
