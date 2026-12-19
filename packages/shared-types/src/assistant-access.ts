import type { AiMode } from './ai.schema';
import type { Capabilities } from './branch-access';
import type { PermissionKey } from './permissions';

/**
 * What a person may do with the internal assistant, decided in ONE place. The API (every assistant route) and every
 * place the web app offers the assistant (the Assistant page, the Knowledge Center panel, the article "ask" card and
 * the dashboard panel) call this, so a mode is never offered by the UI and refused by the server, or the reverse.
 *
 * Two things must both allow it (decisions D-24 and D-25):
 * - the branch: `capabilities.assistant` (Ireland only for now; admins always count as Ireland), and
 * - the person's permissions: `assistant.use` to ask about procedures, plus `assistant.draft` to draft Email and
 *   WhatsApp replies. Drafting without `assistant.use` is not possible.
 */
export interface AssistantAccess {
  /** May ask about procedures (and so open the assistant at all). */
  ask: boolean;
  /** May draft customer replies (Email, WhatsApp). Implies `ask`. */
  draft: boolean;
  /** The modes this person may use, in display order. Empty when the assistant is not theirs. */
  modes: AiMode[];
}

export const ASSISTANT_DRAFT_MODES: readonly AiMode[] = ['email', 'whatsapp'];

const NONE: AssistantAccess = { ask: false, draft: false, modes: [] };

export function assistantAccess(
  capabilities: Pick<Capabilities, 'assistant'>,
  holds: (key: PermissionKey) => boolean,
): AssistantAccess {
  if (!capabilities.assistant || !holds('assistant.use')) return NONE;
  const draft = holds('assistant.draft');
  return { ask: true, draft, modes: draft ? ['procedures', ...ASSISTANT_DRAFT_MODES] : ['procedures'] };
}

export function isDraftMode(mode: AiMode): boolean {
  return ASSISTANT_DRAFT_MODES.includes(mode);
}

/** Whether this mode is allowed for this access. */
export function canUseAssistantMode(access: AssistantAccess, mode: AiMode): boolean {
  return access.modes.includes(mode);
}
