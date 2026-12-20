import { useCallback, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useAiApi } from '@/api/ai.api';
import { useAuth } from '@/contexts/auth-context';
import { queryKeys } from '@/lib/query-keys';
import { readSpotOverrides } from '@/lib/spot-overrides';
import type { AiMode, AskRequestInput, AskResponse, RecalculateOverrides } from '@goldilocks/shared-types';

export interface Exchange {
    id: number;
    mode: AiMode;
    /** What was typed, or the customer's pasted message. */
    question: string;
    /** Email and WhatsApp only: the staff member's notes sent with the message (F-56). */
    staffNotes?: string;
    response?: AskResponse;
    /** The API's plain-language reason when the question couldn't be answered (off, out of credit, unreachable…). */
    error?: string;
}

/** What an entry point asks for: the message or question, and for a draft the staff member's notes (F-56). */
export interface AskSubmission {
    question: string;
    mode: AiMode;
    staffNotes?: string;
    /** The procedure a question was asked from, when it was. */
    about?: string;
}

/**
 * The request body for one ask. Pure, so the Assistant page and the docked panel are tested to send the same
 * structure. The customer's message and the staff notes stay two fields; a procedures question never carries notes.
 */
export function buildAskRequest(input: AskSubmission, spotOverrides?: RecalculateOverrides): AskRequestInput {
    const question = input.question.trim();
    const isDraft = input.mode !== 'procedures';
    const staffNotes = isDraft ? input.staffNotes?.trim() : undefined;
    return {
        // The API has no field for "which procedure", so a question asked from a procedure names it up front.
        // Only a question about the procedures is shaped this way; a pasted customer message is never touched.
        question: input.about && !isDraft ? `About “${input.about}”: ${question}` : question,
        mode: input.mode,
        ...(staffNotes ? { staffNotes } : {}),
        spotOverrides,
    };
}

/**
 * The assistant panel's state. One message in, one answer out - nothing from
 * earlier exchanges is sent to the model, the list is only what the panel
 * shows. It lives in memory and is gone on refresh.
 *
 * Every ask carries the spot the product table is quoting from (a frozen or
 * typed spot, if the user set one), so a price the assistant gives matches the
 * price on screen.
 */
export function useAiAssistant(enabled: boolean) {
    const { getStatus, ask } = useAiApi();
    const { user } = useAuth();
    const [exchanges, setExchanges] = useState<Exchange[]>([]);

    const status = useQuery({
        queryKey: queryKeys.ai.status,
        queryFn: getStatus,
        enabled,
        staleTime: 60_000,
    });

    const mutation = useMutation({
        mutationFn: (body: AskRequestInput) => ask(body),
    });

    const send = useCallback(
        async (submission: AskSubmission) => {
            const body = buildAskRequest(submission, readSpotOverrides(user?.id));
            if (!body.question || mutation.isPending) return;

            const id = Date.now();
            const { mode } = submission;
            setExchanges((current) => [...current, { id, mode, question: submission.question.trim(), staffNotes: body.staffNotes }]);
            try {
                const response = await mutation.mutateAsync(body);
                setExchanges((current) => current.map((item) => (item.id === id ? { ...item, response } : item)));
            } catch (error) {
                const message = error instanceof Error ? error.message : 'Something went wrong.';
                setExchanges((current) => current.map((item) => (item.id === id ? { ...item, error: message } : item)));
            }
        },
        [mutation, user?.id],
    );

    return {
        status: status.data,
        statusError: status.isError,
        exchanges,
        pending: mutation.isPending,
        send,
        clear: () => setExchanges([]),
    };
}
