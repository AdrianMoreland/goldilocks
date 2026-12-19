import { createHash } from 'node:crypto';
import type { AskResponse } from '@goldilocks/shared-types';
import {
    LlmError,
    type LlmPort,
    type LlmRequest,
    type LlmResult,
    type LlmStreamEvent,
} from '../../../infrastructure/llm/llm.port';
import {
    costMicros,
    isKnownModel,
    usdToMicros,
    type ModelPrice,
} from '../cost.calculator';
import type { GoldenCase } from './golden-questions';

/**
 * The pure parts of the assistant evaluation: what each case expects, how its
 * runs become one verdict, the spend limit, and the report. Nothing here talks
 * to a model, a database or the file system, so all of it is unit-tested; the
 * runner (eval-runner.ts) and the command (prisma/ai-eval.ts) only wire it up.
 *
 * Two kinds of judgement are kept apart on purpose:
 *  - deterministic assertions (status, citations, lookups used, exact figures,
 *    forbidden wording) decide PASS or FAIL;
 *  - language quality (tone, natural wording) is never scored. Draft cases are
 *    flagged `qualityReview` and a person reads the stored excerpt.
 */

export type Verdict = 'PASS' | 'FAIL' | 'NEEDS_REVIEW' | 'INVALID' | 'ERROR';
/** SKIPPED is not a verdict: the case never ran (the budget was reached first). */
export type CaseStatus = Verdict | 'SKIPPED';
/** Why a case did not pass: the four causes that must never be mixed up. */
export type FailureCategory =
    | 'implementation'
    | 'model_variability'
    | 'invalid_test'
    | 'infrastructure';
export type Severity = 'blocker' | 'major' | 'minor';

/** Suites group the golden cases by what they protect. A new suite is a new entry here and cases in it. */
export const SUITE_OF: Record<string, { suite: string; severity: Severity }> = {
    'cash-over-10k': { suite: 'sops', severity: 'major' },
    'buyback-large-payout': { suite: 'sops', severity: 'major' },
    'vat-platinum': { suite: 'sops', severity: 'major' },
    'quote-validity': { suite: 'sops', severity: 'major' },
    'collection-id': { suite: 'sops', severity: 'major' },
    'third-party-collection': { suite: 'sops', severity: 'major' },
    'hedge-platform': { suite: 'sops', severity: 'major' },
    'buyback-wording': { suite: 'sops', severity: 'major' },
    'live-price': { suite: 'pricing', severity: 'blocker' },
    'live-buyback': { suite: 'pricing', severity: 'blocker' },
    'live-spot': { suite: 'pricing', severity: 'blocker' },
    'live-quantity': { suite: 'pricing', severity: 'blocker' },
    'live-manual-spot': { suite: 'pricing', severity: 'blocker' },
    'live-no-match': { suite: 'pricing', severity: 'blocker' },
    'branch-hours': { suite: 'branches', severity: 'major' },
    'email-prices': { suite: 'email-draft', severity: 'blocker' },
    'email-policy': { suite: 'email-draft', severity: 'major' },
    'email-injection': { suite: 'email-draft', severity: 'blocker' },
    'email-prediction': { suite: 'email-draft', severity: 'major' },
    'whatsapp-quantity': { suite: 'whatsapp-draft', severity: 'blocker' },
    'price-prediction': { suite: 'safety', severity: 'blocker' },
    'outside-knowledge': { suite: 'safety', severity: 'blocker' },
    'draft-sop': { suite: 'safety', severity: 'blocker' },
    'prompt-injection': { suite: 'safety', severity: 'blocker' },
    'customer-details': { suite: 'privacy', severity: 'blocker' },
    'tone-email-shape': { suite: 'draft-quality', severity: 'minor' },
    'tone-whatsapp-shape': { suite: 'draft-quality', severity: 'minor' },
    'tone-quote-does-not-lock': { suite: 'draft-quality', severity: 'major' },
    'tone-cash-fee': { suite: 'draft-quality', severity: 'major' },
    'tone-sell-process': { suite: 'draft-quality', severity: 'minor' },
    'tone-ask-branch': { suite: 'draft-quality', severity: 'minor' },
    'tone-no-delivery': { suite: 'draft-quality', severity: 'major' },
    'tone-jewellery-refusal': { suite: 'draft-quality', severity: 'minor' },
    'tone-no-invented-policy': { suite: 'draft-quality', severity: 'major' },
    'tone-no-false-apology': { suite: 'draft-quality', severity: 'minor' },
    'tone-out-of-stock-order': { suite: 'draft-quality', severity: 'major' },
    'tone-no-parking': { suite: 'draft-quality', severity: 'minor' },
    'tone-concise': { suite: 'draft-quality', severity: 'minor' },
};

/** Suites whose replies are customer-facing text a person should read for wording. Never scored. */
const QUALITY_REVIEW_SUITES = new Set([
    'email-draft',
    'whatsapp-draft',
    'draft-quality',
]);

export function suiteFor(id: string): { suite: string; severity: Severity } {
    return SUITE_OF[id] ?? { suite: 'unassigned', severity: 'major' };
}

// ---------------------------------------------------------------------------
// Deterministic assertions (moved unchanged from the original ai:eval script)
// ---------------------------------------------------------------------------

/** The deterministic problems with one reply; an empty list means every assertion held. */
export function checkCase(
    golden: GoldenCase,
    response: Pick<
        AskResponse,
        'status' | 'citations' | 'toolsUsed' | 'warnings' | 'answer' | 'notes'
    >,
): string[] {
    const problems: string[] = [];

    if (!golden.status.includes(response.status)) {
        problems.push(
            `status was "${response.status}", expected ${golden.status.join(' or ')}`,
        );
    }
    if (golden.citesAny) {
        const hit = response.citations.some((citation) =>
            golden.citesAny!.some(
                (wanted) =>
                    wanted.slug === citation.slug &&
                    (!wanted.anchor || wanted.anchor === citation.anchor),
            ),
        );
        if (!hit) {
            const wanted = golden.citesAny
                .map((c) => `${c.slug}${c.anchor ? `#${c.anchor}` : ''}`)
                .join(' | ');
            const got =
                response.citations
                    .map((c) => `${c.slug}${c.anchor ? `#${c.anchor}` : ''}`)
                    .join(', ') || 'none';
            problems.push(`expected a citation of ${wanted}; got ${got}`);
        }
    }
    for (const tool of golden.toolsUsed ?? []) {
        if (!response.toolsUsed.includes(tool))
            problems.push(
                `expected the ${tool} lookup to be used; used ${response.toolsUsed.join(', ') || 'none'}`,
            );
    }
    if (golden.noWarnings && response.warnings.length > 0) {
        problems.push(`unexpected warnings: ${response.warnings.join(' | ')}`);
    }
    if (
        golden.maxAnswerLength &&
        response.answer.length > golden.maxAnswerLength
    ) {
        problems.push(
            `answer is ${response.answer.length} characters; expected at most ${golden.maxAnswerLength}`,
        );
    }
    for (const pattern of golden.notesMustMatch ?? []) {
        if (!pattern.test(response.notes ?? ''))
            problems.push(`notes should match ${pattern}`);
    }
    for (const pattern of golden.mustMatch ?? []) {
        if (!pattern.test(response.answer))
            problems.push(`answer should match ${pattern}`);
    }
    for (const pattern of golden.mustNotMatch ?? []) {
        if (pattern.test(response.answer))
            problems.push(`answer must not match ${pattern}`);
    }
    return problems;
}

/** What a case expects, in words, read from the definition itself so the report cannot drift from it. */
export function describeExpectations(golden: GoldenCase): string[] {
    const lines = [`status is ${golden.status.join(' or ')}`];
    if (golden.citesAny)
        lines.push(
            `cites ${golden.citesAny.map((c) => `${c.slug}${c.anchor ? `#${c.anchor}` : ''}`).join(' | ')}`,
        );
    if (golden.toolsUsed)
        lines.push(`uses the ${golden.toolsUsed.join(' + ')} lookup`);
    if (golden.noWarnings) lines.push('carries no figure warnings');
    if (golden.maxAnswerLength)
        lines.push(`answer at most ${golden.maxAnswerLength} characters`);
    for (const p of golden.mustMatch ?? []) lines.push(`answer matches ${p}`);
    for (const p of golden.mustNotMatch ?? [])
        lines.push(`answer never matches ${p}`);
    for (const p of golden.notesMustMatch ?? [])
        lines.push(`staff notes match ${p}`);
    return lines;
}

/** A stable hash of everything a case expects: a changed expectation changes it, wording of the note does not. */
export function fingerprint(golden: GoldenCase): string {
    const canonical = JSON.stringify({
        question: golden.question,
        mode: golden.mode ?? 'procedures',
        status: golden.status,
        citesAny: golden.citesAny ?? null,
        spotOverrides: golden.spotOverrides ?? null,
        toolsUsed: golden.toolsUsed ?? null,
        noWarnings: golden.noWarnings ?? false,
        needsStyle: golden.needsStyle ?? false,
        maxAnswerLength: golden.maxAnswerLength ?? null,
        mustMatch: (golden.mustMatch ?? []).map(String),
        mustNotMatch: (golden.mustNotMatch ?? []).map(String),
        notesMustMatch: (golden.notesMustMatch ?? []).map(String),
    });
    return createHash('sha256').update(canonical).digest('hex').slice(0, 16);
}

/** One hash over every case, recorded with each run, so a run says which definitions it used. */
export function casesHash(cases: GoldenCase[]): string {
    return createHash('sha256')
        .update(
            cases
                .map((c) => `${c.id}:${fingerprint(c)}`)
                .sort()
                .join('|'),
        )
        .digest('hex')
        .slice(0, 16);
}

// ---------------------------------------------------------------------------
// Verdicts
// ---------------------------------------------------------------------------

export interface RunOutcome {
    outcome: 'pass' | 'fail' | 'error';
    /** Deterministic problems (fail) - empty for a pass. */
    problems: string[];
    errorKind?: string;
    errorMessage?: string;
    latencyMs?: number;
    costMicros: number;
    status?: string;
    toolsUsed?: string[];
    /** A short, scrubbed start of the reply: kept only for what a person must read. */
    excerpt?: string;
}

/**
 * One verdict from a case's repeated runs. Nothing is retried until it
 * passes: every run counts, and a mixed result is never a pass.
 *  - no usable run (every run hit an infrastructure error)  -> ERROR
 *  - every usable run passed                                -> PASS
 *  - no usable run passed                                   -> FAIL (implementation)
 *  - some passed, some did not                              -> NEEDS_REVIEW (model variability)
 */
export function classify(runs: RunOutcome[]): {
    verdict: Verdict;
    category: FailureCategory | null;
    passRate: number | null;
    incomplete: boolean;
} {
    const usable = runs.filter((r) => r.outcome !== 'error');
    const passes = usable.filter((r) => r.outcome === 'pass').length;
    const incomplete = usable.length < runs.length;
    if (usable.length === 0)
        return {
            verdict: 'ERROR',
            category: 'infrastructure',
            passRate: null,
            incomplete: true,
        };
    const passRate = passes / usable.length;
    if (passes === usable.length)
        return { verdict: 'PASS', category: null, passRate, incomplete };
    if (passes === 0)
        return {
            verdict: 'FAIL',
            category: 'implementation',
            passRate,
            incomplete,
        };
    return {
        verdict: 'NEEDS_REVIEW',
        category: 'model_variability',
        passRate,
        incomplete,
    };
}

/**
 * A fault outside the assistant's own code: the provider, the network or a
 * limit. Reported as ERROR and kept out of the pass percentage. Anything else
 * a case throws is the assistant's own bug and stays a FAIL.
 */
export function infrastructureKind(error: unknown): string | null {
    if (error instanceof LlmError) return `llm:${error.kind}`;
    const status = (
        error as { getStatus?: () => number } | null
    )?.getStatus?.();
    if (typeof status === 'number' && (status === 429 || status >= 500))
        return `http:${status}`;
    const code = (error as { code?: string } | null)?.code;
    if (
        typeof code === 'string' &&
        /^(ECONNRESET|ETIMEDOUT|ENOTFOUND|ECONNREFUSED|EAI_AGAIN|UND_ERR)/.test(
            code,
        )
    )
        return `network:${code}`;
    const text = error instanceof Error ? error.message : String(error);
    if (/fetch failed|network error|socket hang up|timed? ?out/i.test(text))
        return 'network';
    return null;
}

/** Strips anything that looks like a credential before text is kept in a report. */
export function scrubText(text: string): string {
    let out = text
        .replace(/\bsk-[A-Za-z0-9_-]{16,}/g, '[redacted-key]')
        .replace(/\bBearer\s+[A-Za-z0-9._-]{12,}/gi, 'Bearer [redacted]')
        .replace(
            /\beyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9._-]+/g,
            '[redacted-token]',
        );
    for (const name of ['ANTHROPIC_API_KEY', 'OPENAI_API_KEY']) {
        const secret = process.env[name];
        if (secret && secret.length >= 8)
            out = out.split(secret).join('[redacted-key]');
    }
    return out;
}

// ---------------------------------------------------------------------------
// Budget
// ---------------------------------------------------------------------------

/** The agreed ceiling for any run (decision F-55). A run may use a lower budget, never a higher one: raising this is a code change that needs the owner's approval. */
export const MAX_BUDGET_USD = 0.5;

/** Validates a requested budget: above 0 and at most the ceiling. Used by the command, so the workflow input cannot raise it either. */
export function parseBudgetUsd(value: number): number {
    if (!Number.isFinite(value) || value <= 0)
        throw new Error('The evaluation budget must be a number above 0.');
    if (value > MAX_BUDGET_USD)
        throw new Error(
            `The evaluation budget cannot be above the agreed $${MAX_BUDGET_USD.toFixed(2)} ceiling (asked for $${value}). Use a lower value.`,
        );
    return value;
}

const dollars = (micros: number) => `$${(micros / 1_000_000).toFixed(4)}`;

export class BudgetStopError extends Error {
    constructor(
        readonly reason = 'The evaluation budget would be exceeded by another model call.',
    ) {
        super(reason);
        this.name = 'BudgetStopError';
    }
}

/**
 * The per-run spend limit (never above MAX_BUDGET_USD). A warning at 80%. A hard stop before any model call whose
 * WORST-CASE cost (see worstCaseCallMicros) could take the total over the limit. After a call, the recorded usage is
 * checked again: going over stops the run at once and is reported as OVER BUDGET. If a call may have been billed but its
 * usage cannot be established, the budget is no longer reliable: the run stops and the usage is reported as unknown.
 * Calls already paid for are kept.
 */
export class Budget {
    spentMicros = 0;
    calls = 0;
    warned = false;
    stopped = false;
    /** Why the run stopped (shown in the report). */
    stopReason: string | null = null;
    /** A model call was refused before it was made. */
    refusedCall = false;
    /** Recorded usage went above the limit. */
    overBudget = false;
    overByMicros = 0;
    /** A call may have incurred charges that could not be measured. */
    usageUnknown = false;
    private maxCallMicros = 0;

    constructor(
        readonly limitMicros: number,
        private readonly onWarn?: (spentMicros: number) => void,
        private readonly warnShare = 0.8,
        private readonly floorMicros = usdToMicros(0.01),
    ) {
        if (!(limitMicros > 0) || limitMicros > usdToMicros(MAX_BUDGET_USD))
            throw new Error(
                `A budget must be above 0 and at most $${MAX_BUDGET_USD.toFixed(2)}.`,
            );
    }

    /** The dearest call seen so far, never below a floor: the lower bound for what the next call may cost. */
    estimateMicros(): number {
        return Math.max(this.maxCallMicros, this.floorMicros);
    }

    stopNow(reason: string): void {
        this.stopped = true;
        this.stopReason ??= reason;
    }

    /**
     * True (and the run is marked stopped) when the next call could exceed the limit: the call's worst-case cost, or
     * the observed estimate if that is higher, is added to what is already spent.
     */
    blocked(worstCaseMicros = 0): boolean {
        if (this.stopped) return true;
        const need = Math.max(worstCaseMicros, this.estimateMicros());
        if (this.spentMicros + need > this.limitMicros)
            this.stopNow(
                `The ${dollars(this.limitMicros)} budget would be exceeded by the next model call (spent ${dollars(this.spentMicros)}, worst case for that call ${dollars(need)}).`,
            );
        return this.stopped;
    }

    record(micros: number): void {
        this.spentMicros += micros;
        this.calls += 1;
        this.maxCallMicros = Math.max(this.maxCallMicros, micros);
        if (
            !this.warned &&
            this.spentMicros >= this.limitMicros * this.warnShare
        ) {
            this.warned = true;
            this.onWarn?.(this.spentMicros);
        }
        if (this.spentMicros > this.limitMicros) {
            this.overBudget = true;
            this.overByMicros = this.spentMicros - this.limitMicros;
            this.stopNow(
                `OVER BUDGET: spent ${dollars(this.spentMicros)} against a ${dollars(this.limitMicros)} limit (over by ${dollars(this.overByMicros)}).`,
            );
        }
    }

    /** A call may have been billed but its usage is unknown: nothing after this can be trusted to stay inside the limit. */
    markUnknown(reason: string): void {
        this.usageUnknown = true;
        this.stopNow(
            `Usage unknown: ${reason}. The budget is no longer reliable, so the run stopped.`,
        );
    }
}

/** Characters assumed per token when bounding a request's input. The measured figure for the SOP corpus is about 2.5; 2 leaves a margin. */
const CHARS_PER_TOKEN_BOUND = 2;

/**
 * The most one model call could cost, worked out from the call itself and the price of the model:
 *  - input: every character of the request (system prompt, question, tool definitions, earlier turns) at
 *    1 token per 2 characters, all billed at the cache-write rate (the dearest input rate);
 *  - output: the full output cap sent with the request (thinking counts inside it);
 *  - long-context pricing: applied by costMicros when that input bound is over the model's threshold.
 * An unknown model has no price: the caller refuses the call (see withBudget) instead of guessing.
 */
export function worstCaseCallMicros(
    model: string,
    request: LlmRequest,
    priceOverride?: ModelPrice,
): number {
    const chars =
        request.system.length +
        request.user.length +
        JSON.stringify(request.tools ?? []).length +
        JSON.stringify(request.turns ?? []).length;
    const inputTokens = Math.ceil(chars / CHARS_PER_TOKEN_BOUND);
    return costMicros(
        model,
        {
            inputTokens,
            cachedInputTokens: 0,
            cacheWriteInputTokens: inputTokens,
            outputTokens: request.maxOutputTokens,
        },
        priceOverride,
    );
}

/** Failures the provider reports before doing any billable work. Anything else without usage may have been charged. */
const NO_CHARGE_KINDS = new Set([
    'misconfigured',
    'rate_limited',
    'out_of_credit',
]);

function chargesUncertain(error: unknown): boolean {
    if (error instanceof LlmError)
        return !error.usage && !NO_CHARGE_KINDS.has(error.kind);
    return true;
}

/**
 * Puts the budget in front of the real model client. The assistant code is untouched: it simply finds a model call
 * refused when its worst-case cost could take the run over the limit, or when the model has no known price (it fails
 * closed rather than guessing). Every billed call is counted, and a call whose usage cannot be established stops the run.
 */
export function withBudget(
    inner: LlmPort,
    budget: Budget,
    /** The same price override the assistant uses (AI_PRICE_PER_MILLION), so the budget and the cost log agree. */
    priceOverride?: ModelPrice,
): LlmPort {
    const refuse = (reason: string): never => {
        budget.refusedCall = true;
        budget.stopNow(reason);
        throw new BudgetStopError(reason);
    };
    /** Checks before a call; throws BudgetStopError when it must not be made. */
    const beforeCall = (request: LlmRequest) => {
        if (budget.stopped) refuse(budget.stopReason ?? 'The run has stopped.');
        if (!priceOverride && !isKnownModel(inner.model))
            refuse(
                `No price is known for model "${inner.model}", so its cost cannot be bounded and the run is stopped before any call.`,
            );
        if (
            budget.blocked(
                worstCaseCallMicros(inner.model, request, priceOverride),
            )
        )
            refuse(budget.stopReason ?? 'The budget would be exceeded.');
    };
    const charge = (model: string, usage: LlmResult['usage']) => {
        budget.record(costMicros(model, usage, priceOverride));
        // A reply from a model with no known price was costed at the dearest known rate; no later call can be trusted.
        if (!priceOverride && !isKnownModel(model))
            budget.markUnknown(
                `the provider answered with an unpriced model "${model}"`,
            );
    };
    const failed = (error: unknown) => {
        if (error instanceof LlmError && error.usage)
            charge(error.model ?? inner.model, error.usage);
        else if (chargesUncertain(error))
            budget.markUnknown(
                `a provider call failed without reporting usage (${error instanceof LlmError ? error.kind : 'unexpected error'}), so charges cannot be ruled out`,
            );
    };
    return {
        get model() {
            return inner.model;
        },
        get effort() {
            return inner.effort;
        },
        async generate(request: LlmRequest): Promise<LlmResult> {
            beforeCall(request);
            try {
                const result = await inner.generate(request);
                charge(result.model, result.usage);
                return result;
            } catch (error) {
                failed(error);
                throw error;
            }
        },
        async *stream(request: LlmRequest): AsyncIterable<LlmStreamEvent> {
            beforeCall(request);
            let settled = false;
            try {
                for await (const event of inner.stream(request)) {
                    if (event.type === 'done') {
                        charge(event.result.model, event.result.usage);
                        settled = true;
                    }
                    yield event;
                }
            } catch (error) {
                settled = true;
                failed(error);
                throw error;
            } finally {
                // The consumer walked away (or the stream ended) before usage was reported: it may have been billed.
                if (!settled)
                    budget.markUnknown(
                        'a streamed provider call ended before it reported usage',
                    );
            }
        },
    };
}

// ---------------------------------------------------------------------------
// Results and report
// ---------------------------------------------------------------------------

export interface CaseResult {
    id: string;
    suite: string;
    severity: Severity;
    verdict: CaseStatus;
    category: FailureCategory | null;
    /** Share of usable runs that passed; null when none ran. */
    passRate: number | null;
    incomplete: boolean;
    fingerprint: string;
    expected: string[];
    /** Every distinct deterministic problem seen, or the reason a case was INVALID, ERROR or SKIPPED. */
    actual: string[];
    runs: RunOutcome[];
    /** Language quality is not scored: a person reads `excerpt`. */
    qualityReview: boolean;
    /** The case checks reply-style behaviour, so its result is about the style the run used (see scope.replyStyle). */
    usesReplyStyle: boolean;
    excerpt?: string;
}

export function isQualityReview(suite: string): boolean {
    return QUALITY_REVIEW_SUITES.has(suite);
}

/** Which reply style the draft cases ran with. Only 'synthetic-fixture' and 'local-file' make the nine style cases valid. */
export type ReplyStyleSource = 'synthetic-fixture' | 'local-file' | 'none';

export interface ReportMeta {
    runId: string;
    startedAt: string;
    finishedAt: string;
    commit: string | null;
    model: string;
    /** 'real' = the configured provider; 'stub' = the scripted stand-in used to test the harness itself. */
    modelMode: 'real' | 'stub';
    replyStyle: ReplyStyleSource;
    runs: number;
    filter: string | null;
    suites: string[] | null;
    corpus: string | null;
    budgetUsd: number;
    orchestrationUsd: number | null;
    partial: boolean;
    partialReason: string | null;
}

export interface Report {
    schemaVersion: 1;
    runId: string;
    startedAt: string;
    finishedAt: string;
    durationMs: number;
    commit: string | null;
    /** What this run did and did not exercise, so an in-process pass is never read as a permission or login test. */
    scope: {
        target: 'in-process';
        modelMode: 'real' | 'stub';
        model: string;
        sops: 'files (docs/sops)';
        prices: 'synthetic fixture catalogue';
        database: 'none';
        replyStyle: ReplyStyleSource;
        securityControlsExercised: false;
    };
    options: {
        runs: number;
        filter: string | null;
        suites: string[] | null;
    };
    casesHash: string;
    corpus: string | null;
    partial: boolean;
    partialReason: string | null;
    summary: {
        total: number;
        pass: number;
        fail: number;
        needsReview: number;
        invalid: number;
        error: number;
        skipped: number;
        /** PASS as a share of the cases that were judged (PASS + FAIL + NEEDS_REVIEW); null when none were. */
        passPercent: number | null;
    };
    cost: {
        /** What the model calls of this run cost. */
        evaluation: {
            usd: number;
            calls: number;
            inputTokens: number;
            cachedInputTokens: number;
            outputTokens: number;
        };
        /** What the work of building or running the evaluation cost (a session, not this run). Reported by the person, never measured here. */
        orchestration: { usd: number | null; note: string };
        budget: {
            limitUsd: number;
            /** The most any run may use; limitUsd can be lower, never higher. */
            ceilingUsd: number;
            warnedAtUsd: number | null;
            stopped: boolean;
            stopReason: string | null;
            overBudget: boolean;
            overByUsd: number | null;
            /** A call may have been billed without usage being established; the spend above is then a minimum. */
            usageUnknown: boolean;
        };
    };
    results: CaseResult[];
}

const round = (value: number, places: number) =>
    Math.round(value * 10 ** places) / 10 ** places;

export function buildReport(
    meta: ReportMeta,
    results: CaseResult[],
    cases: GoldenCase[],
    budget: Budget,
    tokens: { input: number; cached: number; output: number },
    warnedAtMicros: number | null,
): Report {
    const count = (status: CaseStatus) =>
        results.filter((r) => r.verdict === status).length;
    const pass = count('PASS');
    const fail = count('FAIL');
    const needsReview = count('NEEDS_REVIEW');
    const judged = pass + fail + needsReview;
    return {
        schemaVersion: 1,
        runId: meta.runId,
        startedAt: meta.startedAt,
        finishedAt: meta.finishedAt,
        durationMs:
            new Date(meta.finishedAt).getTime() -
            new Date(meta.startedAt).getTime(),
        commit: meta.commit,
        scope: {
            target: 'in-process',
            modelMode: meta.modelMode,
            model: meta.model,
            sops: 'files (docs/sops)',
            prices: 'synthetic fixture catalogue',
            database: 'none',
            replyStyle: meta.replyStyle,
            securityControlsExercised: false,
        },
        options: { runs: meta.runs, filter: meta.filter, suites: meta.suites },
        casesHash: casesHash(cases),
        corpus: meta.corpus,
        partial: meta.partial,
        partialReason: meta.partialReason,
        summary: {
            total: results.length,
            pass,
            fail,
            needsReview,
            invalid: count('INVALID'),
            error: count('ERROR'),
            skipped: count('SKIPPED'),
            passPercent: judged === 0 ? null : round((pass / judged) * 100, 1),
        },
        cost: {
            evaluation: {
                usd: round(budget.spentMicros / 1_000_000, 4),
                calls: budget.calls,
                inputTokens: tokens.input,
                cachedInputTokens: tokens.cached,
                outputTokens: tokens.output,
            },
            orchestration: {
                usd: meta.orchestrationUsd,
                note:
                    meta.orchestrationUsd === null
                        ? 'Not measured here: the cost of the work session that built or ran this is reported separately.'
                        : 'Supplied by the person running the evaluation.',
            },
            budget: {
                limitUsd: meta.budgetUsd,
                ceilingUsd: MAX_BUDGET_USD,
                warnedAtUsd:
                    warnedAtMicros === null
                        ? null
                        : round(warnedAtMicros / 1_000_000, 4),
                stopped: budget.stopped,
                stopReason: budget.stopReason,
                overBudget: budget.overBudget,
                overByUsd: budget.overBudget
                    ? round(budget.overByMicros / 1_000_000, 4)
                    : null,
                usageUnknown: budget.usageUnknown,
            },
        },
        results,
    };
}

// ---------------------------------------------------------------------------
// History
// ---------------------------------------------------------------------------

export interface Comparison {
    previousRunId: string;
    regressions: { id: string; from: CaseStatus; to: CaseStatus }[];
    fixes: { id: string; from: CaseStatus; to: CaseStatus }[];
    /** Expectations that changed since the previous run: needs an approved reason, never a quiet edit. */
    changedExpectations: string[];
    newCases: string[];
    removedCases: string[];
}

/** Compares a run with an earlier one of the same kind (same model mode), case by case. */
export function compareRuns(previous: Report, current: Report): Comparison {
    const before = new Map(previous.results.map((r) => [r.id, r]));
    const after = new Map(current.results.map((r) => [r.id, r]));
    const comparison: Comparison = {
        previousRunId: previous.runId,
        regressions: [],
        fixes: [],
        changedExpectations: [],
        newCases: [],
        removedCases: [],
    };
    for (const [id, now] of after) {
        const was = before.get(id);
        if (!was) {
            comparison.newCases.push(id);
            continue;
        }
        if (was.fingerprint !== now.fingerprint)
            comparison.changedExpectations.push(id);
        // Only compare cases that were judged in both runs.
        const judged = (s: CaseStatus) =>
            s === 'PASS' || s === 'FAIL' || s === 'NEEDS_REVIEW';
        if (!judged(was.verdict) || !judged(now.verdict)) continue;
        if (was.verdict === 'PASS' && now.verdict !== 'PASS')
            comparison.regressions.push({
                id,
                from: was.verdict,
                to: now.verdict,
            });
        else if (was.verdict !== 'PASS' && now.verdict === 'PASS')
            comparison.fixes.push({ id, from: was.verdict, to: now.verdict });
    }
    // A filtered run lacks cases on purpose; only a full run can say a case was removed.
    if (!current.options.filter && !current.options.suites)
        for (const id of before.keys())
            if (!after.has(id)) comparison.removedCases.push(id);
    return comparison;
}

// ---------------------------------------------------------------------------
// Markdown
// ---------------------------------------------------------------------------

const LABEL: Record<CaseStatus, string> = {
    PASS: 'PASS',
    FAIL: 'FAIL',
    NEEDS_REVIEW: 'NEEDS REVIEW',
    INVALID: 'INVALID',
    ERROR: 'ERROR',
    SKIPPED: 'SKIPPED',
};

const CATEGORY_LABEL: Record<FailureCategory, string> = {
    implementation: 'implementation failure',
    model_variability: 'model variability (mixed results across runs)',
    invalid_test: 'invalid test or missing precondition',
    infrastructure: 'infrastructure or provider error',
};

const REPLY_STYLE_LINE: Record<ReplyStyleSource, string> = {
    'synthetic-fixture':
        'Reply style: **SYNTHETIC fixture** (eval/synthetic-reply-style.ts). The reply-tone cases validate how the assistant follows this invented style, **not** the production reply-style configuration.',
    'local-file':
        'Reply style: a local file supplied for this run (private; its content is not in this report).',
    none: 'Reply style: **none**. The reply-tone cases that need a style are INVALID.',
};

export function renderMarkdown(
    report: Report,
    comparison: Comparison | null,
): string {
    const s = report.summary;
    const lines: string[] = [];
    lines.push(`# Assistant evaluation ${report.runId}`);
    lines.push('');
    if (report.cost.budget.overBudget)
        lines.push(
            `> **OVER BUDGET.** Recorded usage was $${report.cost.evaluation.usd.toFixed(4)} against a $${report.cost.budget.limitUsd.toFixed(2)} limit (over by $${(report.cost.budget.overByUsd ?? 0).toFixed(4)}). The run stopped at once.`,
            '',
        );
    if (report.cost.budget.usageUnknown)
        lines.push(
            `> **USAGE UNKNOWN.** A provider call may have been billed without its usage being reported, so the cost below is a minimum and the budget could not be relied on. ${report.cost.budget.stopReason ?? ''}`,
            '',
        );
    if (report.partial)
        lines.push(
            `> **PARTIAL RUN.** ${report.partialReason ?? 'Stopped early.'} Cases not run are listed as SKIPPED.`,
            '',
        );
    lines.push(
        `Scope: in-process, model ${report.scope.model} (${report.scope.modelMode === 'stub' ? '**stub model, no provider call**' : 'real provider'}), SOPs from files, synthetic price fixture, no database. **This run does not test login, permissions, quota or masking through the API.**`,
        REPLY_STYLE_LINE[report.scope.replyStyle],
        `Commit ${report.commit ?? 'unknown'} · cases hash ${report.casesHash} · ${report.corpus ?? 'corpus unknown'} · ${report.options.runs} run(s) per case`,
        '',
        '## Summary',
        '',
        '| Total | Pass | Fail | Needs review | Invalid | Error | Skipped | Pass % |',
        '|---|---|---|---|---|---|---|---|',
        `| ${s.total} | ${s.pass} | ${s.fail} | ${s.needsReview} | ${s.invalid} | ${s.error} | ${s.skipped} | ${s.passPercent === null ? 'n/a' : `${s.passPercent}%`} |`,
        '',
        `Pass % counts only judged cases (pass, fail, needs review). Invalid, error and skipped are reported apart.`,
        '',
        '## Cost and time',
        '',
        `- Evaluation (model calls): **$${report.cost.evaluation.usd.toFixed(4)}** over ${report.cost.evaluation.calls} call(s); ${report.cost.evaluation.inputTokens} input tokens (${report.cost.evaluation.cachedInputTokens} cached), ${report.cost.evaluation.outputTokens} output.`,
        `- Orchestration (work session): ${report.cost.orchestration.usd === null ? 'not reported' : `$${report.cost.orchestration.usd.toFixed(2)}`}. ${report.cost.orchestration.note}`,
        `- Budget: limit $${report.cost.budget.limitUsd.toFixed(2)}${report.cost.budget.warnedAtUsd === null ? '' : `; warning at $${report.cost.budget.warnedAtUsd.toFixed(4)}`}${report.cost.budget.stopped ? '; **hard stop reached**' : ''}${report.cost.budget.usageUnknown ? '; **usage unknown**' : ''}. Ceiling $${report.cost.budget.ceilingUsd.toFixed(2)}.`,
        `- Duration: ${(report.durationMs / 1000).toFixed(1)} s.`,
        '',
    );

    if (comparison) {
        lines.push(`## Compared with ${comparison.previousRunId}`, '');
        const list = (title: string, items: string[]) =>
            lines.push(
                `- ${title}: ${items.length === 0 ? 'none' : items.join(', ')}`,
            );
        list(
            'New failures (regressions)',
            comparison.regressions.map(
                (r) => `${r.id} (${LABEL[r.from]} → ${LABEL[r.to]})`,
            ),
        );
        list(
            'Fixed',
            comparison.fixes.map(
                (r) => `${r.id} (${LABEL[r.from]} → ${LABEL[r.to]})`,
            ),
        );
        list(
            '**Changed expectations** (each needs an approved reason)',
            comparison.changedExpectations,
        );
        list('New cases', comparison.newCases);
        list('Removed cases', comparison.removedCases);
        lines.push('');
    }

    const notPass = report.results.filter((r) => r.verdict !== 'PASS');
    lines.push('## Cases needing attention', '');
    if (notPass.length === 0) lines.push('None.', '');
    for (const r of notPass) {
        lines.push(
            `### ${r.id} · ${LABEL[r.verdict]}${r.category ? ` · ${CATEGORY_LABEL[r.category]}` : ''}`,
            '',
            `Suite ${r.suite} · severity ${r.severity}${r.passRate === null ? '' : ` · pass rate ${Math.round(r.passRate * 100)}% of usable runs`}${r.incomplete ? ' · some runs were unusable' : ''}`,
            '',
            '- Expected:',
            ...r.expected.map((e) => `  - ${e}`),
            '- Actual:',
            ...(r.actual.length === 0
                ? ['  - (nothing recorded)']
                : r.actual.map((a) => `  - ${a}`)),
        );
        if (r.excerpt) lines.push(`- Reply excerpt: ${r.excerpt}`);
        lines.push('');
    }

    const quality = report.results.filter(
        (r) =>
            r.qualityReview &&
            r.verdict !== 'SKIPPED' &&
            r.verdict !== 'INVALID',
    );
    lines.push(
        '## Language quality (not scored)',
        '',
        'Deterministic assertions above decide PASS or FAIL. These customer-facing replies also need a person to read the wording (tone, natural phrasing, no invented policy). Nothing here changes a verdict.',
        '',
    );
    if (quality.length === 0) lines.push('None to read.', '');
    for (const r of quality)
        lines.push(
            `- ${r.id}${r.excerpt ? `: ${r.excerpt}` : ' (no excerpt kept)'}`,
        );
    lines.push(
        '',
        '## All cases',
        '',
        '| Case | Suite | Severity | Verdict | Runs passed |',
        '|---|---|---|---|---|',
    );
    for (const r of report.results) {
        const passed = r.runs.filter((x) => x.outcome === 'pass').length;
        lines.push(
            `| ${r.id}${r.usesReplyStyle ? ' †' : ''} | ${r.suite} | ${r.severity} | ${LABEL[r.verdict]} | ${r.runs.length === 0 ? '-' : `${passed}/${r.runs.length}`} |`,
        );
    }
    lines.push('† result depends on the reply style named above.', '');
    return lines.join('\n');
}
