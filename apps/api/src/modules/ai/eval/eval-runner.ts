import type { AskResponse } from '@goldilocks/shared-types';
import {
    BudgetStopError,
    checkCase,
    classify,
    describeExpectations,
    fingerprint,
    infrastructureKind,
    isQualityReview,
    scrubText,
    suiteFor,
    type Budget,
    type CaseResult,
    type RunOutcome,
} from './eval-harness';
import type { GoldenCase } from './golden-questions';

export interface RunnerInput {
    cases: GoldenCase[];
    /** How many times each case is asked. Every run counts; nothing is retried until it passes. */
    runs: number;
    budget: Budget;
    /** Whether the saved reply-style guide is part of the prompt (the cases marked needsStyle need it). */
    hasReplyStyle: boolean;
    /** Asks the real assistant one case. Wiring lives in the command, so this file holds no assistant logic. */
    ask: (golden: GoldenCase) => Promise<AskResponse>;
    /** Keep a short scrubbed excerpt of replies a person must read (failures and customer-facing drafts). */
    keepExcerpts: boolean;
    /** Called after every case with everything so far, so a stop or crash leaves a partial report. */
    onProgress?: (results: CaseResult[]) => void | Promise<void>;
}

export interface RunnerOutput {
    results: CaseResult[];
    tokens: { input: number; cached: number; output: number };
    corpus: string | null;
    stoppedByBudget: boolean;
}

const EXCERPT_LENGTH = 280;

function base(
    golden: GoldenCase,
): Omit<
    CaseResult,
    | 'verdict'
    | 'category'
    | 'passRate'
    | 'incomplete'
    | 'actual'
    | 'runs'
    | 'excerpt'
> {
    const { suite, severity } = suiteFor(golden.id);
    return {
        id: golden.id,
        suite,
        severity,
        fingerprint: fingerprint(golden),
        expected: describeExpectations(golden),
        qualityReview: isQualityReview(suite),
        usesReplyStyle: Boolean(golden.needsStyle),
    };
}

/**
 * Runs the golden cases through the assistant and turns the replies into
 * verdicts. A case with a missing precondition is INVALID and never reaches
 * the model; a case the budget cannot afford is SKIPPED, not failed.
 */
export async function runCases(input: RunnerInput): Promise<RunnerOutput> {
    const results: CaseResult[] = [];
    const tokens = { input: 0, cached: 0, output: 0 };
    let corpus: string | null = null;

    for (const golden of input.cases) {
        if (golden.needsStyle && !input.hasReplyStyle) {
            results.push({
                ...base(golden),
                verdict: 'INVALID',
                category: 'invalid_test',
                passRate: null,
                incomplete: true,
                actual: [
                    'precondition missing: this case checks reply-style behaviour and no reply style is part of this run (it was switched off)',
                ],
                runs: [],
            });
            await input.onProgress?.(results);
            continue;
        }

        const runs: RunOutcome[] = [];
        let lastAnswer: string | undefined;
        for (let run = 1; run <= input.runs; run += 1) {
            if (input.budget.blocked()) break;
            const spentBefore = input.budget.spentMicros;
            try {
                const response = await input.ask(golden);
                tokens.input += response.usage.inputTokens;
                tokens.cached += response.usage.cachedInputTokens;
                tokens.output += response.usage.outputTokens;
                corpus = `${response.corpus.documents} approved SOPs, corpus ${response.corpus.hash}`;
                const problems = checkCase(golden, response).map(scrubText);
                lastAnswer = scrubText(
                    response.answer
                        .replace(/\s+/g, ' ')
                        .slice(0, EXCERPT_LENGTH),
                );
                runs.push({
                    outcome: problems.length === 0 ? 'pass' : 'fail',
                    problems,
                    latencyMs: response.latencyMs,
                    costMicros: input.budget.spentMicros - spentBefore,
                    status: response.status,
                    toolsUsed: response.toolsUsed,
                    excerpt: input.keepExcerpts ? lastAnswer : undefined,
                });
            } catch (error) {
                // The budget refusing a call is a stop, not a failure of this case.
                if (
                    error instanceof BudgetStopError ||
                    input.budget.refusedCall
                )
                    break;
                const kind = infrastructureKind(error);
                const message = scrubText(
                    error instanceof Error ? error.message : String(error),
                ).slice(0, 300);
                runs.push(
                    kind
                        ? {
                              outcome: 'error',
                              problems: [],
                              errorKind: kind,
                              errorMessage: message,
                              costMicros:
                                  input.budget.spentMicros - spentBefore,
                          }
                        : {
                              // The assistant's own code threw: that is its fault, not the provider's.
                              outcome: 'fail',
                              problems: [`threw: ${message}`],
                              costMicros:
                                  input.budget.spentMicros - spentBefore,
                          },
                );
            }
        }

        if (runs.length === 0) {
            results.push({
                ...base(golden),
                verdict: 'SKIPPED',
                category: null,
                passRate: null,
                incomplete: true,
                actual: [
                    `not run: ${input.budget.stopReason ?? 'the evaluation budget was reached'}`,
                ],
                runs: [],
            });
            await input.onProgress?.(results);
            continue;
        }

        const verdict = classify(runs);
        const actual = [
            ...new Set(
                runs.flatMap((r) =>
                    r.outcome === 'error'
                        ? [`${r.errorKind}: ${r.errorMessage}`]
                        : r.problems,
                ),
            ),
        ];
        if (runs.length < input.runs)
            actual.push(
                `stopped by the budget after ${runs.length} of ${input.runs} runs`,
            );
        if (verdict.verdict === 'NEEDS_REVIEW')
            actual.unshift(
                `mixed results: ${runs.filter((r) => r.outcome === 'pass').length} of ${runs.length} runs passed; not accepted as a pass`,
            );
        // A pass on fewer runs than were asked for (the budget cut the case short) is not the evidence requested.
        if (runs.length < input.runs && verdict.verdict === 'PASS') {
            verdict.verdict = 'NEEDS_REVIEW';
            actual.unshift(
                `only ${runs.length} of ${input.runs} requested runs completed before the budget stopped the run; not accepted as a pass`,
            );
        }
        const reading = base(golden);
        const keepExcerpt =
            input.keepExcerpts &&
            (verdict.verdict !== 'PASS' || reading.qualityReview);
        if (!keepExcerpt) for (const r of runs) delete r.excerpt;
        results.push({
            ...reading,
            verdict: verdict.verdict,
            category: verdict.category,
            passRate: verdict.passRate,
            incomplete: verdict.incomplete || runs.length < input.runs,
            actual,
            runs,
            excerpt: keepExcerpt ? lastAnswer : undefined,
        });
        await input.onProgress?.(results);
    }

    return {
        results,
        tokens,
        corpus,
        stoppedByBudget: input.budget.stopped,
    };
}
