import type { AiMode } from '@goldilocks/shared-types';
import type { AskSubmission } from '@/hooks/use-ai-assistant.hook';

/**
 * What one entry point sends (F-56). The Assistant page and the docked panel both build their request here, so they
 * send the same structure. A procedures question never carries notes, whatever is still typed in the notes box from a
 * draft before the mode was switched; blank notes are no notes.
 */
export function submissionFor(input: { mode: AiMode; question: string; notes: string; about?: string }): AskSubmission {
    const staffNotes = input.mode !== 'procedures' ? input.notes.trim() : '';
    return {
        question: input.question,
        mode: input.mode,
        ...(staffNotes ? { staffNotes } : {}),
        ...(input.about ? { about: input.about } : {}),
    };
}
