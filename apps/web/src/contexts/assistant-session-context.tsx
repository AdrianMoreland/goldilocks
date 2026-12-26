import * as React from 'react';
import type { AiMode } from '@goldilocks/shared-types';
import { preview } from '@/config/features';
import { useAuth } from '@/contexts/auth-context';
import { useAssistantDock } from '@/contexts/docks-context';
import { useAiAssistant } from '@/hooks/use-ai-assistant.hook';

/** Everything the assistant panel remembers: the conversation and what is being typed. */
export function useAssistantSessionState(enabled: boolean) {
    const assistant = useAiAssistant(enabled);
    const [mode, setMode] = React.useState<AiMode | null>(null);
    const [draft, setDraft] = React.useState('');
    // The staff member's notes for a draft (F-56). Kept while switching modes, never sent with a procedures question.
    const [notes, setNotes] = React.useState('');
    return { assistant, mode, setMode, draft, setDraft, notes, setNotes };
}

export type AssistantSession = ReturnType<typeof useAssistantSessionState>;

const AssistantSessionContext = React.createContext<AssistantSession | null>(null);

/**
 * Behind `preview.v12`: holds the panel's conversation above the router, so it follows a person from page to page
 * (each page mounts its own layout, and so its own panel). Off, the panel keeps its own, as before.
 */
export function AssistantSessionProvider({ children }: { children: React.ReactNode }) {
    if (!preview.v12) return <>{children}</>;
    return <SharedSession>{children}</SharedSession>;
}

function SharedSession({ children }: { children: React.ReactNode }) {
    const { user } = useAuth();
    const { open, close, clearContext } = useAssistantDock();
    const session = useAssistantSessionState(open);

    // A conversation can hold a customer's message: it must not reach whoever signs in next.
    const userId = user?.id ?? null;
    const [owner, setOwner] = React.useState(userId);
    if (owner !== userId) {
        setOwner(userId);
        session.assistant.clear();
        session.setMode(null);
        session.setDraft('');
        session.setNotes('');
    }
    const previous = React.useRef(userId);
    React.useEffect(() => {
        if (previous.current === userId) return;
        // Signing in from nothing leaves the panel as it is; a change of person shuts it.
        if (previous.current !== null) {
            close();
            clearContext();
        }
        previous.current = userId;
    }, [userId, close, clearContext]);

    return <AssistantSessionContext.Provider value={session}>{children}</AssistantSessionContext.Provider>;
}

export function useSharedAssistantSession(): AssistantSession {
    const session = React.useContext(AssistantSessionContext);
    if (!session) throw new Error('useSharedAssistantSession must be used within AssistantSessionProvider');
    return session;
}
