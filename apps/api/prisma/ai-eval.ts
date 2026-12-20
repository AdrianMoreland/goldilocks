import 'dotenv/config';
import { execSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { readFileSync } from 'node:fs';
import { ConfigService } from '@nestjs/config';
import { ReplyStyleSchema, type ReplyStyle } from '@goldilocks/shared-types';
import type { LlmPort } from '../src/infrastructure/llm/llm.port';
import { createLlmClient } from '../src/infrastructure/llm/llm.module';
import { isKnownModel, usdToMicros } from '../src/modules/ai/cost.calculator';
import {
    buildEvalAssistant,
    EVAL_ACTOR,
} from '../src/modules/ai/eval/eval-assistant';
import {
    Budget,
    buildReport,
    type ReplyStyleSource,
    casesHash,
    isApprovedModel,
    parseBudgetUsd,
    unapprovedModelReason,
    suiteFor,
    withBudget,
    type CaseResult,
    type Report,
} from '../src/modules/ai/eval/eval-harness';
import { runCases } from '../src/modules/ai/eval/eval-runner';
import { loadPrevious, writeReport } from '../src/modules/ai/eval/eval-store';
import {
    GOLDEN_QUESTIONS,
    type GoldenCase,
} from '../src/modules/ai/eval/golden-questions';
import { ScriptedLlm } from '../src/modules/ai/eval/scripted-llm';
import { SYNTHETIC_REPLY_STYLE } from '../src/modules/ai/eval/synthetic-reply-style';
import { AiSettings } from '../src/modules/ai/ai.settings';

/**
 * Runs the golden questions through the REAL assistant code (AskService, prompt, tools, figure check) and the
 * approved SOPs read from docs/sops, over a synthetic price catalogue. It needs no database and no credentials
 * except the model's own API key. It spends model budget, so it only runs when asked:
 *
 *   pnpm --filter api ai:eval                       # every case, one run each
 *   pnpm --filter api ai:eval cash-over             # cases whose id contains the text
 *   pnpm --filter api ai:eval -- --suite pricing,safety --runs 3
 *   pnpm --filter api ai:eval -- --dry-run          # cases and destination; no model call
 *
 * Options: --ids a,b,c (exactly these cases), --runs N (each case asked N times; every run counts, nothing is retried until it passes),
 * --budget USD (default and ceiling 0.50; a higher value is refused). The budget is BEST-EFFORT protection, not a billing
 * guarantee: it warns at 80%, stops before a call whose conservative estimated cost would pass the limit, reports
 * any overspend afterwards (exit code 3), and keeps a partial report. Only usage the provider reported is counted:
 * the adapter retries failed requests (up to 3 times) and a failed attempt may be billed without being recorded.
 * Only the approved model (claude-haiku-5-5, the default) can be used; any other model, however it is configured
 * (AI_MODEL, AI_PROVIDER), is refused before any request. For a hard cap, give the key its own provider-side spend limit.
 * Other options: --out DIR (reports; default the private repository's docs/agents/eval-runs), --no-excerpts (no reply text in
 * files or output), --stub-input-tokens N (token usage each stub call is charged, to exercise the budget),
 * --orchestration-usd N (what the work session cost, recorded apart from the model spend),
 * --reply-style-file FILE (JSON {guide, examples}: a private reply style from a local file, instead of the
 * synthetic fixture), --no-reply-style (the nine style cases become INVALID), --stub-model (a scripted stand-in that tests the harness itself; no provider call, labelled in the report).
 *
 * Exit code: 0 every case passed, 1 any FAIL, 2 anything else not passed (needs review, invalid, error, skipped),
 * 3 the budget could not be kept or relied on (over budget, or a call's usage unknown).
 * Quota, answer cache and question log are switched off: a test run must not use anyone's allowance or write rows.
 * This is the in-process evaluation: it does not exercise login, permissions or quota (that needs a staging environment).
 */

const DEFAULT_BUDGET_USD = 0.5;
const repoRoot = resolve(__dirname, '../../..');

function flag(args: string[], name: string): string | undefined {
    const at = args.indexOf(name);
    return at >= 0 ? args[at + 1] : undefined;
}

function fail(message: string): never {
    console.error(message);
    process.exit(1);
}

function positiveNumber(
    args: string[],
    name: string,
    fallback: number,
): number {
    const raw = flag(args, name);
    if (raw === undefined) return fallback;
    const value = Number(raw);
    if (!Number.isFinite(value) || value <= 0)
        fail(`${name} needs a number above 0.`);
    return value;
}

function commit(): string | null {
    try {
        return execSync('git rev-parse --short HEAD', {
            cwd: repoRoot,
            stdio: ['ignore', 'pipe', 'ignore'],
        })
            .toString()
            .trim();
    } catch {
        return null;
    }
}

async function main() {
    // Running this script is the explicit opt-in to spend tokens.
    process.env.AI_ENABLED = 'true';
    process.env.NODE_ENV = 'production';

    const args = process.argv.slice(2);
    const valued = new Set([
        '--runs',
        '--budget',
        '--out',
        '--suite',
        '--orchestration-usd',
        '--reply-style-file',
        '--stub-input-tokens',
        '--ids',
    ]);
    const filter = args.find(
        (arg, i) =>
            !arg.startsWith('--') && !(i > 0 && valued.has(args[i - 1])),
    );
    const runs = positiveNumber(args, '--runs', 1);
    if (!Number.isInteger(runs))
        fail('--runs needs a whole number of at least 1.');
    let budgetUsd = DEFAULT_BUDGET_USD;
    try {
        // Lower than the agreed $0.50 ceiling is fine; higher is refused, here and so in the workflow too.
        budgetUsd = parseBudgetUsd(
            positiveNumber(args, '--budget', DEFAULT_BUDGET_USD),
        );
    } catch (error) {
        fail(error instanceof Error ? error.message : String(error));
    }
    const suites = flag(args, '--suite')
        ?.split(',')
        .map((s) => s.trim());
    const orchestrationRaw = flag(args, '--orchestration-usd');
    const orchestrationUsd =
        orchestrationRaw === undefined ? null : Number(orchestrationRaw);
    if (orchestrationUsd !== null && !(orchestrationUsd >= 0))
        fail('--orchestration-usd needs a number of 0 or more.');
    const stub = args.includes('--stub-model');
    const styleFile = flag(args, '--reply-style-file');
    // The nine reply-tone cases need a reply style. Default: the synthetic, version-controlled fixture, so a run
    // needs no database. A local file overrides it; --no-reply-style leaves those cases INVALID.
    let style: ReplyStyle | null = SYNTHETIC_REPLY_STYLE;
    let replyStyle: ReplyStyleSource = 'synthetic-fixture';
    if (styleFile) {
        const parsed = ReplyStyleSchema.safeParse(
            JSON.parse(readFileSync(styleFile, 'utf8')),
        );
        if (!parsed.success)
            fail('--reply-style-file is not a valid reply style.');
        style = parsed.data;
        replyStyle = 'local-file';
    } else if (args.includes('--no-reply-style')) {
        style = null;
        replyStyle = 'none';
    }
    const keepExcerpts = !args.includes('--no-excerpts');

    const ids = flag(args, '--ids')
        ?.split(',')
        .map((id) => id.trim());
    if (ids) {
        const unknown = ids.filter(
            (id) => !GOLDEN_QUESTIONS.some((g) => g.id === id),
        );
        if (unknown.length > 0)
            fail(`Unknown case id(s): ${unknown.join(', ')}`);
    }
    const cases = GOLDEN_QUESTIONS.filter(
        (g) =>
            (!ids || ids.includes(g.id)) &&
            (!filter || g.id.includes(filter)) &&
            (!suites || suites.includes(suiteFor(g.id).suite)),
    );
    if (cases.length === 0)
        fail('No golden case matches that filter or suite.');

    const privateDocs = join(repoRoot, '..', 'goldilocks-private', 'docs');
    const out = flag(args, '--out') ?? join(privateDocs, 'agents', 'eval-runs');
    if (!flag(args, '--out') && !existsSync(privateDocs))
        fail(
            'The private repository (../goldilocks-private) is not beside this one: pass --out DIR for the reports.',
        );

    console.log(
        `${cases.length} case(s) x ${runs} run(s); budget $${budgetUsd.toFixed(2)}; reports in ${out}`,
    );
    if (args.includes('--dry-run')) {
        for (const g of cases)
            console.log(
                `  ${g.id}  [${suiteFor(g.id).suite}, ${g.mode ?? 'procedures'}]`,
            );
        console.log('Dry run: no model was called.');
        return;
    }

    const config = new ConfigService();
    let llm: LlmPort;
    try {
        llm = stub
            ? new ScriptedLlm([
                  {
                      text: 'NO_ANSWER: stub reply, not produced by a model.',
                      inputTokens: positiveNumber(
                          args,
                          '--stub-input-tokens',
                          12_000,
                      ),
                  },
              ])
            : createLlmClient(config);
    } catch (error) {
        fail(
            `The model could not be set up (${error instanceof Error ? error.message : String(error)}). Set ANTHROPIC_API_KEY, or use --stub-model to test only the harness.`,
        );
    }

    // Before any request, whatever configured the model (AI_MODEL, AI_PROVIDER or the default).
    if (!isApprovedModel(llm.model)) fail(unapprovedModelReason(llm.model));
    const priceOverride = new AiSettings(config).priceOverride;
    if (!priceOverride && !isKnownModel(llm.model))
        fail(
            `No price is known for model "${llm.model}", so the budget cannot be estimated. Nothing was called.`,
        );

    let warnedAt: number | null = null;
    const budget = new Budget(usdToMicros(budgetUsd), (spent) => {
        warnedAt = spent;
        console.warn(
            `BUDGET WARNING: $${(spent / 1_000_000).toFixed(4)} spent, over 80% of the $${budgetUsd.toFixed(2)} limit. The run stops before a call whose estimated cost would pass it (best effort, not a billing guarantee).`,
        );
    });
    const budgeted = withBudget(llm, budget, priceOverride);
    const { service } = buildEvalAssistant(budgeted, config, style);
    // A case about a row that cannot be quoted runs on a named variant of the fixture catalogue: same assistant,
    // same budget, one service per variant, built only when a case needs it.
    const variantServices = new Map<string, typeof service>();
    const serviceFor = (golden: GoldenCase) => {
        if (!golden.catalogue) return service;
        let found = variantServices.get(golden.catalogue);
        if (!found) {
            found = buildEvalAssistant(
                budgeted,
                config,
                style,
                golden.catalogue,
            ).service;
            variantServices.set(golden.catalogue, found);
        }
        return found;
    };

    const startedAt = new Date();
    const runId = startedAt
        .toISOString()
        .replace(/[-:]/g, '')
        .replace(/\.\d+Z$/, 'Z');
    const modelMode = stub ? 'stub' : 'real';
    const previous = await loadPrevious(out, modelMode, runId);
    console.log(
        `Model: ${llm.model}${stub ? ' (STUB: scripted, no provider call)' : ''}; SOPs from docs/sops, synthetic price fixture, reply style: ${replyStyle}, no database.\n`,
    );

    let corpus: string | null = null;
    const tokens = { input: 0, cached: 0, output: 0 };
    const snapshot = (
        results: CaseResult[],
        partial: boolean,
        reason: string | null,
    ): Report =>
        buildReport(
            {
                runId,
                startedAt: startedAt.toISOString(),
                finishedAt: new Date().toISOString(),
                commit: commit(),
                model: llm.model,
                modelMode,
                replyStyle,
                runs,
                filter: filter ?? null,
                suites: suites ?? null,
                corpus,
                budgetUsd,
                orchestrationUsd,
                partial,
                partialReason: reason,
            },
            results,
            cases,
            budget,
            tokens,
            warnedAt,
        );

    let printed = 0;
    const outcome = await runCases({
        cases,
        runs,
        budget,
        hasReplyStyle: style !== null,
        keepExcerpts,
        ask: (golden) =>
            serviceFor(golden).ask(
                {
                    question: golden.question,
                    mode: golden.mode ?? 'procedures',
                    staffNotes: golden.staffNotes,
                    spotOverrides: golden.spotOverrides,
                },
                EVAL_ACTOR,
            ),
        onProgress: async (results) => {
            for (; printed < results.length; printed += 1) {
                const r = results[printed];
                const passed = r.runs.filter(
                    (x) => x.outcome === 'pass',
                ).length;
                console.log(
                    `${r.verdict.padEnd(12)} ${r.id}  [${r.suite}]${r.runs.length > 1 ? `  ${passed}/${r.runs.length}` : ''}`,
                );
                for (const line of r.actual) console.log(`      ${line}`);
            }
            // After every case: a stop or a crash still leaves a readable partial report.
            await writeReport(
                out,
                snapshot(results, true, 'run in progress'),
                previous,
            );
        },
    });
    corpus = outcome.corpus;
    tokens.input = outcome.tokens.input;
    tokens.cached = outcome.tokens.cached;
    tokens.output = outcome.tokens.output;

    const report = snapshot(
        outcome.results,
        outcome.stoppedByBudget,
        outcome.stoppedByBudget ? budget.stopReason : null,
    );
    const written = await writeReport(out, report, previous);

    const s = report.summary;
    console.log(
        `\n${s.pass} pass, ${s.fail} fail, ${s.needsReview} needs review, ${s.invalid} invalid, ${s.error} error, ${s.skipped} skipped of ${s.total}` +
            `${s.passPercent === null ? '' : ` (${s.passPercent}% of judged)`}${report.partial ? ' - PARTIAL RUN' : ''}`,
    );
    console.log(
        `Evaluation cost $${report.cost.evaluation.usd.toFixed(4)} (${report.cost.evaluation.calls} calls); orchestration ${report.cost.orchestration.usd === null ? 'not measured here' : `$${report.cost.orchestration.usd}`}; cases ${casesHash(cases)}`,
    );
    if (written.comparison) {
        const c = written.comparison;
        console.log(
            `Against ${c.previousRunId}: ${c.regressions.length} regression(s), ${c.fixes.length} fixed, ${c.changedExpectations.length} changed expectation(s)`,
        );
    }
    console.log(`Report: ${written.markdown}`);
    // 3: the budget could not be kept or relied on (over the limit, or usage unknown). It outranks the case results.
    if (budget.overBudget || budget.usageUnknown) {
        console.error(
            budget.overBudget
                ? 'OVER BUDGET: see the report.'
                : 'USAGE UNKNOWN: a provider call may have been billed without usage; see the report.',
        );
        process.exitCode = 3;
        return;
    }
    process.exitCode =
        s.fail > 0
            ? 1
            : s.needsReview + s.invalid + s.error + s.skipped > 0
              ? 2
              : 0;
}

main().catch((error) => {
    console.error(error);
    process.exit(1);
});
