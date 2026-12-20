import { z } from 'zod';
import { RecalculateOverridesSchema } from './market-data.schema';

/**
 * Internal AI assistant (roadmap 1.5; plan in docs/AI-AGENT-PLAN.md).
 * One question in, one answer out - no conversation history is sent.
 */

/**
 * What the staff member wants from the assistant:
 *  procedures - answer a question about how the desk works (from the approved SOPs)
 *  email      - they pasted a customer's email; draft a reply to send back
 *  whatsapp   - the same, for a WhatsApp message (shorter, less formal)
 */
export const AiModeEnum = z.enum(['procedures', 'email', 'whatsapp']);
export type AiMode = z.infer<typeof AiModeEnum>;

/** Long enough for a real question, short enough that nobody pastes a document (and its tokens) into it. */
export const AI_QUESTION_MAX_LENGTH = 500;
/** A pasted customer message is longer than a question, but still bounded. */
export const AI_MESSAGE_MAX_LENGTH = 4000;

export function aiInputLimit(mode: AiMode): number {
  return mode === 'procedures' ? AI_QUESTION_MAX_LENGTH : AI_MESSAGE_MAX_LENGTH;
}

/** Staff notes for a draft (F-56): instructions and context, shorter than the customer's message. */
export const AI_STAFF_NOTES_MAX_LENGTH = 1000;

export const AskRequestSchema = z
  .object({
    /** A question (procedures) or the customer's pasted message (email, whatsapp). */
    question: z.string().trim().min(1).max(AI_MESSAGE_MAX_LENGTH),
    mode: AiModeEnum.default('procedures'),
    /**
     * Email and WhatsApp only (F-56): the staff member's own instructions or context for the reply, e.g. stock,
     * an ordering timeframe or a payment step. Trusted drafting guidance, but never above the procedures, tool
     * figures or policy. Kept apart from `question` all the way to the model. Empty or blank means none;
     * non-empty notes in procedures mode are refused (a question has no reply to instruct).
     */
    staffNotes: z
      .string()
      .trim()
      .max(AI_STAFF_NOTES_MAX_LENGTH)
      .transform((notes) => notes || undefined)
      .optional(),
    /**
     * The spot the product table is quoting from, when the user has frozen or typed one - otherwise
     * the live spot is used. Sent so a price the assistant quotes matches the price on screen.
     */
    spotOverrides: RecalculateOverridesSchema.optional(),
  })
  .refine((request) => request.question.length <= aiInputLimit(request.mode), {
    path: ['question'],
    message: 'That is too long for a question. Keep it under 500 characters.',
  })
  .refine((request) => request.mode !== 'procedures' || request.staffNotes === undefined, {
    path: ['staffNotes'],
    message: 'Staff notes are only for drafting an email or WhatsApp reply.',
  });
export type AskRequest = z.infer<typeof AskRequestSchema>;
/** What a client sends: `mode` may be left out and defaults to "procedures". */
export type AskRequestInput = z.input<typeof AskRequestSchema>;

/**
 * answered - answered from the SOPs, with at least one valid citation
 * refused  - the approved SOPs don't cover it (or it isn't confirmed), and the assistant said so
 * uncited  - the model answered but cited nothing the library recognises; shown with a warning
 */
export const AiAnswerStatusEnum = z.enum(['answered', 'refused', 'uncited']);
export type AiAnswerStatus = z.infer<typeof AiAnswerStatusEnum>;

/** A section of a SOP the answer relied on. `anchor` is null for a citation of a whole SOP. */
export const AiCitationSchema = z.object({
  slug: z.string(),
  anchor: z.string().nullable(),
  title: z.string(),
  heading: z.string().nullable(),
});
export type AiCitation = z.infer<typeof AiCitationSchema>;

export const AiUsageSchema = z.object({
  inputTokens: z.number().int(),
  /** The part of the input served from the model vendor's prompt cache (billed at a fraction). */
  cachedInputTokens: z.number().int(),
  /** The part of the input written to the prompt cache (some vendors bill it above the normal input rate). */
  cacheWriteInputTokens: z.number().int().optional(),
  outputTokens: z.number().int(),
});
export type AiUsage = z.infer<typeof AiUsageSchema>;

/**
 * What the spot behind a priced answer was, for the staff member only (it is not part of the reply):
 * `custom` = a frozen or typed spot, `stale` = a live spot that may be out of date, `healthy` = a fresh live spot.
 */
export const AiSpotNoteSchema = z.object({
  tone: z.enum(['custom', 'stale', 'healthy']),
  message: z.string(),
});
export type AiSpotNote = z.infer<typeof AiSpotNoteSchema>;

export const AskResponseSchema = z.object({
  /** The logged question's id, used to rate the answer. Null when the log row could not be written. */
  questionId: z.number().int().nullable().default(null),
  /** Markdown. Citations are left in as `[[slug#section]]`, which the reader turns into links. */
  answer: z.string(),
  mode: AiModeEnum,
  status: AiAnswerStatusEnum,
  citations: z.array(AiCitationSchema),
  model: z.string(),
  usage: AiUsageSchema,
  latencyMs: z.number().int(),
  /** Which SOPs the answer was based on - the audit trail for "what did it know when it said that?". */
  corpus: z.object({ documents: z.number().int(), hash: z.string() }),
  /** Served from the answer cache: no model call, so usage is zero. */
  cached: z.boolean(),
  /** Email/WhatsApp only: notes for the staff member (what the reply assumes, what to check), apart from the message to send. `answer` is the message itself. */
  notes: z.string().nullable(),
  /** Things to check before relying on the answer, e.g. a figure that did not come from a price lookup, or prices that may be out of date. */
  warnings: z.array(z.string()),
  /** Present only when the answer used a price lookup. Shown to staff beside the answer, never written into it. */
  spotNote: AiSpotNoteSchema.nullable(),
  /** Which live lookups the answer used (getSpot, findProductPrices, getBranch). Empty for a pure SOP answer. */
  toolsUsed: z.array(z.string()),
});
export type AskResponse = z.infer<typeof AskResponseSchema>;

export const AiStatusSchema = z.object({
  enabled: z.boolean(),
  model: z.string(),
});
export type AiStatus = z.infer<typeof AiStatusSchema>;

/**
 * What POST /ai/ask/stream sends, one JSON object per server-sent event:
 *  delta - a piece of the answer as the model writes it (shown live, may still be corrected)
 *  tool  - the assistant is looking something up (e.g. a price); no text yet
 *  done  - the final, validated answer; the reader replaces whatever it streamed with this
 *  error - the question could not be answered; `status` is the HTTP status it would have had
 */
export const AskStreamEventSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('delta'), text: z.string() }),
  z.object({ type: z.literal('tool'), name: z.string() }),
  z.object({ type: z.literal('done'), response: AskResponseSchema }),
  z.object({ type: z.literal('error'), status: z.number().int(), message: z.string() }),
]);
export type AskStreamEvent = z.infer<typeof AskStreamEventSchema>;

/** The company's reply voice for drafted emails and WhatsApp messages: one private row of company_settings, never committed. */
export const REPLY_STYLE_SETTING_KEY = 'ai.replyStyle';
export const REPLY_STYLE_MAX_LENGTH = 40_000;

export const ReplyStyleSchema = z.object({
  guide: z.string().max(REPLY_STYLE_MAX_LENGTH),
  examples: z.string().max(REPLY_STYLE_MAX_LENGTH),
});
export type ReplyStyle = z.infer<typeof ReplyStyleSchema>;

/** What the admin editor shows: the saved style (empty when none), and who last changed it and when. */
export const ReplyStyleResponseSchema = ReplyStyleSchema.extend({
  updatedAt: z.string().nullable(),
  updatedBy: z.string().nullable(),
});
export type ReplyStyleResponse = z.infer<typeof ReplyStyleResponseSchema>;

/**
 * Admin report: assistant questions that went unanswered (status refused or uncited).
 * Procedure questions carry their scrubbed text. Email and WhatsApp requests never do:
 * only the mode and the length of the pasted message are reported.
 */
export const AiUnansweredStatusEnum = z.enum(['refused', 'uncited']);
export type AiUnansweredStatus = z.infer<typeof AiUnansweredStatusEnum>;

export const AI_UNANSWERED_WEEKS = 8;

export const AiUnansweredQuerySchema = z.object({
  /** Leave out for both statuses. */
  status: AiUnansweredStatusEnum.optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});
export type AiUnansweredQuery = z.infer<typeof AiUnansweredQuerySchema>;

export const AiUnansweredItemSchema = z.object({
  id: z.number().int(),
  createdAt: z.iso.datetime(),
  status: AiUnansweredStatusEnum,
  mode: AiModeEnum,
  /** The scrubbed question. Null for email and WhatsApp, whatever was stored. */
  question: z.string().nullable(),
  /** Length of the pasted customer message. Email and WhatsApp only; null when unknown. */
  length: z.number().int().nullable(),
});
export type AiUnansweredItem = z.infer<typeof AiUnansweredItemSchema>;

export const AiUnansweredWeekSchema = z.object({
  /** ISO week, e.g. "2026-W50". */
  week: z.string(),
  /** The Monday the week starts on, YYYY-MM-DD. */
  weekStart: z.string(),
  refused: z.number().int(),
  uncited: z.number().int(),
});
export type AiUnansweredWeek = z.infer<typeof AiUnansweredWeekSchema>;

export const AiUnansweredReportSchema = z.object({
  items: z.array(AiUnansweredItemSchema),
  page: z.number().int(),
  pageSize: z.number().int(),
  /** Rows matching the status filter. */
  total: z.number().int(),
  /** The last 8 ISO weeks, oldest first, both statuses always counted (the filter does not apply). */
  weeks: z.array(AiUnansweredWeekSchema),
});
export type AiUnansweredReport = z.infer<typeof AiUnansweredReportSchema>;
