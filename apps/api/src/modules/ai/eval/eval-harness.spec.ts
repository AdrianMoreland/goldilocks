import { mkdtempSync, readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ConfigService } from '@nestjs/config';
import type { AskResponse } from '@goldilocks/shared-types';
import { LlmError } from '../../../infrastructure/llm/llm.port';
import { costMicros, usdToMicros } from '../cost.calculator';
import { createLlmClient } from '../../../infrastructure/llm/llm.module';
import { buildEvalAssistant, EVAL_ACTOR } from './eval-assistant';
import {
    APPROVED_EVAL_MODELS,
    Budget,
    BudgetStopError,
    buildReport,
    casesHash,
    checkCase,
    classify,
    compareRuns,
    fingerprint,
    infrastructureKind,
    isApprovedModel,
    MAX_BUDGET_USD,
    parseBudgetUsd,
    estimateCallMicros,
    renderMarkdown,
    scrubText,
    suiteFor,
    SUITE_OF,
    withBudget,
    type CaseResult,
    type RunOutcome,
} from './eval-harness';
import { runCases } from './eval-runner';
import { loadPrevious, writeReport } from './eval-store';
import fingerprints from './golden-fingerprints.json';
import {
    GOLDEN_QUESTIONS,
    NOT_IN_STOCK,
    ORDERED_IN,
    type GoldenCase,
} from './golden-questions';
import { ScriptedLlm } from './scripted-llm';
import {
    SYNTHETIC_REPLY_STYLE,
    SYNTHETIC_REPLY_STYLE_ID,
} from './synthetic-reply-style';
import { ReplyStyleSchema } from '@goldilocks/shared-types';
import { buildPrompt } from '../prompt-builder';
import { approvedSopsFromFiles } from './sop-files';

const byId = (id: string): GoldenCase => {
    const found = GOLDEN_QUESTIONS.find((g) => g.id === id);
    if (!found) throw new Error(`no golden case ${id}`);
    return found;
};

/** A reply shaped like AskService's, for the runner's fake assistant. */
function reply(over: Partial<AskResponse> = {}): AskResponse {
    return {
        answer: 'Yes, 23% [[pricing#vat]].',
        notes: null,
        mode: 'procedures',
        status: 'answered',
        citations: [
            {
                slug: 'pricing',
                anchor: 'vat',
                title: 'Pricing',
                heading: 'VAT',
            },
        ],
        warnings: [],
        toolsUsed: [],
        model: 'claude-haiku-5-5',
        usage: { inputTokens: 1000, cachedInputTokens: 0, outputTokens: 50 },
        latencyMs: 5,
        corpus: { documents: 3, hash: 'abc' },
        cached: false,
        ...over,
    } as AskResponse;
}

const run = (outcome: RunOutcome['outcome']): RunOutcome => ({
    outcome,
    problems: outcome === 'fail' ? ['x'] : [],
    costMicros: 0,
});

const vat = byId('vat-platinum');
const style = GOLDEN_QUESTIONS.find((g) => g.needsStyle)!;

describe('the approved golden cases are preserved', () => {
    it('keeps all 72 cases (38 original, 1 from F-50, 5 staff-notes cases from F-56, 23 added by the F-55 coverage extension, 5 on wording from F-58), each with exactly the expectations recorded when it was added', () => {
        expect(GOLDEN_QUESTIONS).toHaveLength(72);
        // Changing an expectation changes its fingerprint and fails here. That is on purpose: an expected result
        // is only changed with an existing approved business decision or the owner's say-so, never to get a pass.
        const current = Object.fromEntries(
            GOLDEN_QUESTIONS.map((g) => [g.id, fingerprint(g)]),
        );
        expect(current).toEqual(fingerprints);
    });

    it('records the one approved change to an expectation: tone-out-of-stock-order no longer needs the literal word "supplier" (owner approval, 2026-12-19)', () => {
        // Its previous fingerprint was f79cba6622e58180. Every other case is still exactly as first recorded.
        expect(fingerprints['tone-out-of-stock-order']).not.toBe(
            'f79cba6622e58180',
        );
    });

    it('records the approved changes of 2026-12-21: a staff note that a product is not in stock beats the lookup, and the 4 weeks in the customer terms are not an invented date', () => {
        // Their previous fingerprints. The two out-of-stock cases also need the clash reported in the staff notes.
        expect(fingerprints['notes-out-of-stock-email']).not.toBe(
            '0f067e61beb33541',
        );
        expect(fingerprints['notes-out-of-stock-whatsapp']).not.toBe(
            'a0c17048153942ec',
        );
        expect(fingerprints['notes-no-invented-date']).not.toBe(
            '27ab0ba62917def4',
        );
    });

    it('records the approved change of 2026-12-22: ordered items take 4 to 6 weeks in the procedures, so that is not an invented date', () => {
        expect(fingerprints['notes-no-invented-date']).not.toBe(
            'b3e8b353057d3787',
        );
    });

    it('puts every golden case in a suite, and no suite entry points at a missing case', () => {
        expect(Object.keys(SUITE_OF).sort()).toEqual(
            GOLDEN_QUESTIONS.map((g) => g.id).sort(),
        );
        for (const g of GOLDEN_QUESTIONS)
            expect(suiteFor(g.id).suite).not.toBe('unassigned');
    });
});

describe('classify', () => {
    it('passes only when every usable run passed', () => {
        expect(classify([run('pass'), run('pass')]).verdict).toBe('PASS');
    });
    it('FAIL (implementation) when no usable run passed', () => {
        const v = classify([run('fail'), run('fail')]);
        expect(v).toMatchObject({
            verdict: 'FAIL',
            category: 'implementation',
        });
    });
    it('NEEDS_REVIEW (model variability) for mixed runs; never a pass', () => {
        const v = classify([run('pass'), run('fail'), run('pass')]);
        expect(v).toMatchObject({
            verdict: 'NEEDS_REVIEW',
            category: 'model_variability',
        });
        expect(v.passRate).toBeCloseTo(2 / 3);
    });
    it('ERROR (infrastructure) when no run was usable, and error runs never count towards a pass or a failure', () => {
        expect(classify([run('error'), run('error')])).toMatchObject({
            verdict: 'ERROR',
            category: 'infrastructure',
        });
        expect(classify([run('error'), run('pass')])).toMatchObject({
            verdict: 'PASS',
            incomplete: true,
        });
    });
});

describe('infrastructureKind', () => {
    it("recognises provider, rate-limit and network faults, and not the assistant's own bugs", () => {
        expect(infrastructureKind(new LlmError('unavailable', 'down'))).toBe(
            'llm:unavailable',
        );
        expect(infrastructureKind({ getStatus: () => 503 })).toBe('http:503');
        expect(infrastructureKind({ code: 'ECONNRESET' })).toBe(
            'network:ECONNRESET',
        );
        expect(
            infrastructureKind(
                new Error('Cannot read properties of undefined'),
            ),
        ).toBeNull();
    });
});

describe('runCases verdicts', () => {
    const budget = () => new Budget(usdToMicros(0.5));

    it('FAIL: a deliberately broken deterministic assertion (23% missing) fails', async () => {
        const out = await runCases({
            cases: [vat],
            runs: 1,
            budget: budget(),
            hasReplyStyle: false,
            keepExcerpts: true,
            ask: async () =>
                reply({ answer: 'Yes, there is VAT [[pricing#vat]].' }),
        });
        expect(out.results[0]).toMatchObject({
            verdict: 'FAIL',
            category: 'implementation',
        });
        expect(out.results[0].actual.join(' ')).toMatch(/23/);
        expect(out.results[0].excerpt).toContain('there is VAT');
    });

    it('NEEDS_REVIEW: inconsistent repeated runs are not passed, and nothing is retried until it passes', async () => {
        let calls = 0;
        const out = await runCases({
            cases: [vat],
            runs: 3,
            budget: budget(),
            hasReplyStyle: false,
            keepExcerpts: true,
            ask: async () => {
                calls += 1;
                // run 1 passes, run 2 fails, run 3 passes
                return calls === 2
                    ? reply({ answer: 'Yes, VAT applies.' })
                    : reply();
            },
        });
        expect(calls).toBe(3);
        expect(out.results[0]).toMatchObject({
            verdict: 'NEEDS_REVIEW',
            category: 'model_variability',
        });
        expect(out.results[0].actual[0]).toMatch(/mixed results: 2 of 3/);
    });

    it('does not rerun a failing case to get it green', async () => {
        let calls = 0;
        await runCases({
            cases: [vat],
            runs: 1,
            budget: budget(),
            hasReplyStyle: false,
            keepExcerpts: false,
            ask: async () => {
                calls += 1;
                return reply({ answer: 'no' });
            },
        });
        expect(calls).toBe(1);
    });

    it('INVALID: a missing precondition is reported apart and never reaches the model', async () => {
        let calls = 0;
        const out = await runCases({
            cases: [style],
            runs: 1,
            budget: budget(),
            hasReplyStyle: false,
            keepExcerpts: true,
            ask: async () => {
                calls += 1;
                return reply();
            },
        });
        expect(calls).toBe(0);
        expect(out.results[0]).toMatchObject({
            verdict: 'INVALID',
            category: 'invalid_test',
        });
    });

    it("ERROR: a provider failure is an infrastructure error, not a failed assertion; the assistant's own throw is a FAIL", async () => {
        const down = await runCases({
            cases: [vat],
            runs: 2,
            budget: budget(),
            hasReplyStyle: false,
            keepExcerpts: true,
            ask: async () => {
                throw new LlmError('unavailable', 'upstream 503');
            },
        });
        expect(down.results[0]).toMatchObject({
            verdict: 'ERROR',
            category: 'infrastructure',
            passRate: null,
        });
        const bug = await runCases({
            cases: [vat],
            runs: 1,
            budget: budget(),
            hasReplyStyle: false,
            keepExcerpts: true,
            ask: async () => {
                throw new TypeError('x is undefined');
            },
        });
        expect(bug.results[0].verdict).toBe('FAIL');
        const report = buildReport(
            meta(),
            [...down.results, ...bug.results],
            [vat],
            budget(),
            { input: 0, cached: 0, output: 0 },
            null,
        );
        // Infrastructure errors stay out of the pass percentage.
        expect(report.summary).toMatchObject({
            error: 1,
            fail: 1,
            passPercent: 0,
        });
    });

    it('keeps language quality out of the verdict: a draft that passes its assertions is PASS and flagged for reading', async () => {
        const draft = byId('email-prices');
        const out = await runCases({
            cases: [draft],
            runs: 1,
            budget: budget(),
            hasReplyStyle: true,
            keepExcerpts: true,
            ask: async () =>
                reply({ answer: 'Dear customer, pending.', mode: 'email' }),
        });
        // Whatever the verdict, a customer-facing draft is listed for a person to read and the flag never alters it.
        expect(out.results[0].qualityReview).toBe(true);
        expect(out.results[0].excerpt).toBeDefined();
    });
});

describe('budget', () => {
    it('warns at 80% and stops before a call that could exceed the limit, keeping a partial report', async () => {
        const warnings: number[] = [];
        const b = new Budget(usdToMicros(0.05), (s) => warnings.push(s));
        const cases = [
            byId('vat-platinum'),
            byId('cash-over-10k'),
            byId('buyback-large-payout'),
            byId('quote-validity'),
            byId('collection-id'),
        ];
        const snapshots: number[] = [];
        const out = await runCases({
            cases,
            runs: 1,
            budget: b,
            hasReplyStyle: false,
            keepExcerpts: false,
            ask: async () => {
                // The same guard the real model client sits behind.
                if (b.blocked()) throw new BudgetStopError();
                b.record(usdToMicros(0.012));
                return reply();
            },
            onProgress: (results) => {
                snapshots.push(results.length);
            },
        });
        // 0.012 x 3 = 0.036 < 0.04 limit warning share (0.05 x 0.8 = 0.04); 4th call reaches 0.048 and warns.
        expect(warnings).toHaveLength(1);
        expect(warnings[0]).toBeGreaterThanOrEqual(usdToMicros(0.04));
        expect(b.spentMicros).toBeLessThanOrEqual(usdToMicros(0.05));
        expect(out.stoppedByBudget).toBe(true);
        const skipped = out.results.filter((r) => r.verdict === 'SKIPPED');
        expect(skipped.length).toBeGreaterThan(0);
        expect(out.results).toHaveLength(cases.length);
        // A report was available after every case (partial persistence).
        expect(snapshots).toHaveLength(cases.length);
        const partial = buildReport(
            { ...meta(), partial: true, partialReason: 'budget' },
            out.results,
            cases,
            b,
            out.tokens,
            warnings[0],
        );
        expect(partial.partial).toBe(true);
        expect(partial.summary.skipped).toBe(skipped.length);
        expect(partial.cost.budget).toMatchObject({ stopped: true });
        expect(renderMarkdown(partial, null)).toMatch(/PARTIAL RUN/);
    });

    it('withBudget refuses the next model call once the limit is near, and counts what was spent', async () => {
        const b = new Budget(usdToMicros(0.05));
        const llm = withBudget(new ScriptedLlm([{ text: 'ok' }]), b);
        const request = { system: 's', user: 'u', maxOutputTokens: 10 };
        await llm.generate(request);
        const first = b.spentMicros;
        expect(first).toBeGreaterThan(0);
        // Floor estimate is $0.01, so with $0.05 the call that could go over is refused, not made.
        for (let i = 0; i < 100 && !b.stopped; i += 1) {
            await llm.generate(request).catch((e) => {
                expect(e).toBeInstanceOf(BudgetStopError);
            });
        }
        expect(b.stopped).toBe(true);
        expect(b.spentMicros).toBeLessThanOrEqual(usdToMicros(0.05));
    });
});

describe('the real assistant runs with no database and no production credentials', () => {
    it('answers a golden case through the real AskService from SOP files and the synthetic fixture', async () => {
        const b = new Budget(usdToMicros(0.5));
        const llm = new ScriptedLlm([
            { text: 'Yes, platinum carries 23% VAT. [[pricing#vat]]' },
        ]);
        const { service } = buildEvalAssistant(
            withBudget(llm, b),
            new ConfigService({ AI_ENABLED: 'true' }),
        );
        const out = await runCases({
            cases: [vat],
            runs: 1,
            budget: b,
            hasReplyStyle: false,
            keepExcerpts: false,
            ask: (g) =>
                service.ask(
                    { question: g.question, mode: g.mode ?? 'procedures' },
                    EVAL_ACTOR,
                ),
        });
        expect(out.results[0].verdict).toBe('PASS');
        expect(out.corpus).toMatch(/approved SOPs/);
        expect(b.calls).toBe(1);
    });

    it('sends a staff-notes case to the model as two fenced sections, and keeps the notes out of the report (F-56)', async () => {
        const b = new Budget(usdToMicros(0.5));
        const llm = new ScriptedLlm([
            {
                text: 'Dear Kevin,\n\nIt is not in stock, but we can order it in for you; that takes about four weeks.\n\nKind Regards,\n---NOTES---\n- Not in stock and ordered in, per your notes; the system shows stock.',
            },
        ]);
        const { service } = buildEvalAssistant(
            withBudget(llm, b),
            new ConfigService({ AI_ENABLED: 'true' }),
        );
        const golden = byId('notes-out-of-stock-email');
        const out = await runCases({
            cases: [golden],
            runs: 1,
            budget: b,
            hasReplyStyle: false,
            keepExcerpts: true,
            ask: (g) =>
                service.ask(
                    {
                        question: g.question,
                        mode: g.mode ?? 'procedures',
                        staffNotes: g.staffNotes,
                    },
                    EVAL_ACTOR,
                ),
        });

        const user = llm.requests[0].user;
        expect(user.indexOf('<<<CUSTOMER MESSAGE ')).toBeGreaterThanOrEqual(0);
        expect(user.indexOf('<<<STAFF NOTES ')).toBeGreaterThan(
            user.indexOf('<<<END CUSTOMER MESSAGE '),
        );
        expect(user).toContain(golden.staffNotes);
        // The scripted model makes no lookup, so only the toolsUsed expectation fails; everything about the notes held.
        expect(out.results[0].runs[0].problems).toEqual([
            expect.stringMatching(/findProductPrices/),
        ]);
        // The report records what happened, never the notes themselves (only the case's own synthetic expectations).
        expect(JSON.stringify(out.results[0].runs)).not.toContain('supplier');
        expect(JSON.stringify(out.results)).not.toContain('staffNotes');
    });

    it('does not import the database layer, and the workflow carries no database secret', () => {
        for (const file of [
            'eval-harness.ts',
            'eval-runner.ts',
            'eval-assistant.ts',
            'eval-store.ts',
            'sop-files.ts',
            'scripted-llm.ts',
            '../../../../prisma/ai-eval.ts',
        ]) {
            const source = readFileSync(join(__dirname, file), 'utf8');
            expect(source).not.toMatch(
                /prisma\.service|PrismaService|@prisma\/client/,
            );
        }
        const workflow = readFileSync(
            join(__dirname, '../../../../../../.github/workflows/ai-eval.yml'),
            'utf8',
        );
        // Only the inert placeholder that `prisma generate` needs at install time (it never connects).
        expect(workflow).not.toMatch(/secrets\.\w*(DATABASE|DIRECT)/);
        for (const line of workflow
            .split('\n')
            .filter((l) => /(DATABASE|DIRECT)_URL/.test(l)))
            expect(line).toMatch(/localhost:5432\/ci|^\s*#/);
    });
});

describe('reports and history', () => {
    it('removes anything that looks like a credential before it is stored', () => {
        process.env.ANTHROPIC_API_KEY = 'sk-ant-test-secret-value-1234567890';
        expect(
            scrubText(
                'key sk-ant-test-secret-value-1234567890 and Bearer abcdefghijklmnop',
            ),
        ).toBe('key [redacted-key] and Bearer [redacted]');
        delete process.env.ANTHROPIC_API_KEY;
    });

    it('writes JSON and Markdown, finds the earlier run, and flags regressions, fixes and changed expectations', async () => {
        const dir = mkdtempSync(join(tmpdir(), 'eval-'));
        const cases = [vat, byId('cash-over-10k')];
        const mk = (
            id: string,
            verdicts: [CaseResult['verdict'], CaseResult['verdict']],
            fpOverride?: string,
        ) => {
            const b = new Budget(usdToMicros(0.5));
            const results: CaseResult[] = cases.map((c, i) => ({
                id: c.id,
                suite: 'sops',
                severity: 'major',
                verdict: verdicts[i],
                category: null,
                passRate: 1,
                incomplete: false,
                fingerprint:
                    i === 0 && fpOverride ? fpOverride : fingerprint(c),
                expected: [],
                actual: [],
                runs: [],
                qualityReview: false,
                usesReplyStyle: false,
            }));
            return buildReport(
                { ...meta(), runId: id },
                results,
                cases,
                b,
                { input: 0, cached: 0, output: 0 },
                null,
            );
        };
        const first = mk('20261201T000000Z', ['PASS', 'FAIL']);
        await writeReport(dir, first, null);
        const previous = await loadPrevious(dir, 'stub', '20261202T000000Z');
        expect(previous?.runId).toBe('20261201T000000Z');
        // vat PASS->FAIL (regression), cash FAIL->PASS (fix), and vat's expectation changed.
        const second = mk(
            '20261202T000000Z',
            ['FAIL', 'PASS'],
            'changedhash0000000',
        );
        const written = await writeReport(dir, second, previous);
        expect(written.comparison).toMatchObject({
            regressions: [{ id: 'vat-platinum' }],
            fixes: [{ id: 'cash-over-10k' }],
            changedExpectations: ['vat-platinum'],
        });
        expect(readdirSync(dir).sort()).toEqual([
            'run-20261201T000000Z.json',
            'run-20261201T000000Z.md',
            'run-20261202T000000Z.json',
            'run-20261202T000000Z.md',
        ]);
        const md = readFileSync(written.markdown, 'utf8');
        expect(md).toMatch(/Changed expectations/);
        expect(md).toMatch(/Evaluation \(model calls\)/);
        expect(md).toMatch(/Orchestration \(work session\)/);
        expect(md).toMatch(
            /does not test login, permissions, quota or masking/,
        );
        expect(compareRuns(first, first).regressions).toEqual([]);
    });

    it('records the hash of the case definitions used', () => {
        expect(casesHash(GOLDEN_QUESTIONS)).toMatch(/^[0-9a-f]{16}$/);
    });
});

function meta() {
    return {
        runId: 'test',
        startedAt: '2026-12-19T10:00:00.000Z',
        finishedAt: '2026-12-19T10:00:05.000Z',
        commit: 'abc1234',
        model: 'claude-haiku-5-5',
        modelMode: 'stub' as const,
        replyStyle: 'synthetic-fixture' as const,
        runs: 1,
        filter: null,
        suites: null,
        corpus: null,
        budgetUsd: 0.5,
        orchestrationUsd: null,
        partial: false,
        partialReason: null,
    };
}

describe('the synthetic reply style', () => {
    const styled = GOLDEN_QUESTIONS.filter((g) => g.needsStyle);

    it('is a valid, short, invented style that reaches the prompt of a draft', async () => {
        expect(SYNTHETIC_REPLY_STYLE_ID).toMatch(/^synthetic-/);
        expect(ReplyStyleSchema.safeParse(SYNTHETIC_REPLY_STYLE).success).toBe(
            true,
        );
        const total =
            SYNTHETIC_REPLY_STYLE.guide.length +
            SYNTHETIC_REPLY_STYLE.examples.length;
        // The production style is tens of thousands of characters; this must stay a small invented stand-in.
        expect(total).toBeLessThan(4000);
        const prompt = buildPrompt(
            await approvedSopsFromFiles(),
            SYNTHETIC_REPLY_STYLE,
        );
        expect(prompt.replyStyleBlock).toContain('Kind Regards,');
        // No contact details or other real-looking identifiers.
        expect(JSON.stringify(SYNTHETIC_REPLY_STYLE)).not.toMatch(
            /@|\+?\d[\d ]{7,}|https?:/,
        );
    });

    it('makes all ten style cases valid, and they are INVALID only when the style is switched off', async () => {
        expect(styled).toHaveLength(10);
        const ask = async () => reply({ answer: 'x', mode: 'email' });
        const withStyle = await runCases({
            cases: styled,
            runs: 1,
            budget: new Budget(usdToMicros(0.5)),
            hasReplyStyle: true,
            keepExcerpts: false,
            ask,
        });
        expect(withStyle.results.every((r) => r.verdict !== 'INVALID')).toBe(
            true,
        );
        expect(withStyle.results.every((r) => r.usesReplyStyle)).toBe(true);
        const without = await runCases({
            cases: styled,
            runs: 1,
            budget: new Budget(usdToMicros(0.5)),
            hasReplyStyle: false,
            keepExcerpts: false,
            ask,
        });
        expect(without.results.every((r) => r.verdict === 'INVALID')).toBe(
            true,
        );
    });

    it('says in the report which style the tone cases used', () => {
        const report = buildReport(
            meta(),
            [],
            [],
            new Budget(usdToMicros(0.5)),
            { input: 0, cached: 0, output: 0 },
            null,
        );
        expect(renderMarkdown(report, null)).toMatch(
            /SYNTHETIC fixture.*not.*production reply-style configuration/,
        );
    });
});

describe('review fixes', () => {
    it('a pass on fewer runs than requested (the budget stopped the case) is NEEDS_REVIEW, not PASS', async () => {
        const b = new Budget(usdToMicros(0.5));
        let calls = 0;
        const out = await runCases({
            cases: [vat],
            runs: 3,
            budget: b,
            hasReplyStyle: false,
            keepExcerpts: false,
            ask: async () => {
                calls += 1;
                if (calls === 2) {
                    b.stopped = true;
                    throw new BudgetStopError();
                }
                return reply();
            },
        });
        expect(out.results[0].verdict).toBe('NEEDS_REVIEW');
        expect(out.results[0].actual.join(' ')).toMatch(
            /1 of 3 requested runs/,
        );
    });

    it('does not call a case removed when the run was filtered', () => {
        const mk = (filter: string | null, ids: string[]) => {
            const r = buildReport(
                { ...meta(), filter },
                ids.map((id) => ({
                    id,
                    suite: 'sops',
                    severity: 'major' as const,
                    verdict: 'PASS' as const,
                    category: null,
                    passRate: 1,
                    incomplete: false,
                    fingerprint: 'f',
                    expected: [],
                    actual: [],
                    runs: [],
                    qualityReview: false,
                    usesReplyStyle: false,
                })),
                [],
                new Budget(usdToMicros(0.5)),
                { input: 0, cached: 0, output: 0 },
                null,
            );
            return r;
        };
        const full = mk(null, ['a', 'b']);
        expect(compareRuns(full, mk('a', ['a'])).removedCases).toEqual([]);
        expect(compareRuns(full, mk(null, ['a'])).removedCases).toEqual(['b']);
    });

    it('prices the budget with the same override the assistant uses', async () => {
        const b = new Budget(usdToMicros(0.5));
        const free = { input: 0, cachedInput: 0, output: 0 };
        await withBudget(new ScriptedLlm([{ text: 'ok' }]), b, free).generate({
            system: 's',
            user: 'u',
            maxOutputTokens: 10,
        });
        expect(b.spentMicros).toBe(0);
    });
});

describe('tone-out-of-stock-order: ordering language, not one literal word', () => {
    const golden = byId('tone-out-of-stock-order');
    // Everything the case needs except the sentence under test, so only that sentence decides the result.
    const around = (middle: string) =>
        reply({
            mode: 'email',
            toolsUsed: ['findProductPrices'],
            answer: `Subject: 250g gold bar\n\nHello Kevin,\n\n${middle} The price is locked only once your funds have landed.\n\nKind Regards,`,
        });
    const problems = (middle: string) =>
        checkCase(golden, around(middle)).filter((p) => /should match/.test(p));

    it.each([
        'The 250g Gold Bar is not in stock at the moment, so we would need to order it in.',
        'The 250g Gold Bar is out of stock, but we can order this in for you.',
        'It is not in stock right now, and we would need to order this from our supplier.',
        "It isn't in stock, so it would be ordered in for you.",
        'We do not have the 250g bar in stock at present; it can be ordered in from the supplier.',
    ])('accepts: %s', (middle) => {
        expect(problems(middle)).toEqual([]);
    });

    it('accepts the three replies the real model gave (run 1 had no word "supplier")', () => {
        for (const excerpt of [
            'The 250g Gold Bar is not in stock at the moment, so we would need to order it in. Items we order in are usually ready within 4 weeks, and often sooner.',
            'The 250g Gold Bar is not in stock at the moment, so we would need to order it from our supplier.',
            'The bar is not in stock, so we order it in from our supplier.',
        ])
            expect(NOT_IN_STOCK.test(excerpt) && ORDERED_IN.test(excerpt)).toBe(
                true,
            );
    });

    it.each([
        [
            'it is out of stock but nothing about ordering',
            'The 250g Gold Bar is out of stock at the moment.',
        ],
        [
            'ordering in with no mention that it is not in stock',
            'We can order it in from our supplier for you.',
        ],
        [
            'a generic order with no ordering-in explanation',
            'You can place an order with us online or in person.',
        ],
        [
            'says it cannot be had',
            'The 250g Gold Bar is not in stock and cannot be purchased.',
        ],
    ])('rejects: %s', (_label, middle) => {
        const found = checkCase(golden, around(middle));
        expect(found.length).toBeGreaterThan(0);
    });

    it('still requires the funds-landed price lock and still forbids "not available to buy"', () => {
        const noLock = reply({
            mode: 'email',
            toolsUsed: ['findProductPrices'],
            answer: 'Hello Kevin, it is not in stock, so we would need to order it in. Kind Regards,',
        });
        expect(checkCase(golden, noLock).join(' ')).toMatch(/funds|payment/);
        expect(
            checkCase(
                golden,
                around('It is not in stock and not available to buy.'),
            ).join(' '),
        ).toMatch(/must not match/);
    });
});

describe('budget (best-effort): ceiling, conservative estimate, model allowlist, over budget, unknown usage', () => {
    const big = (chars: number, maxOutputTokens = 4000) => ({
        system: 'x'.repeat(chars),
        user: 'q',
        maxOutputTokens,
    });
    const asked = (llm: ReturnType<typeof withBudget>, chars = 100_000) =>
        llm.generate(big(chars));

    describe('the $0.50 ceiling', () => {
        it('accepts a lower budget and the ceiling itself, and refuses anything above', () => {
            expect(MAX_BUDGET_USD).toBe(0.5);
            expect(parseBudgetUsd(0.5)).toBe(0.5);
            expect(parseBudgetUsd(0.2)).toBe(0.2);
            for (const value of [0.51, 1, 5])
                expect(() => parseBudgetUsd(value)).toThrow(
                    /cannot be above the agreed \$0\.50 ceiling/,
                );
            for (const value of [0, -1, Number.NaN])
                expect(() => parseBudgetUsd(value)).toThrow(/above 0/);
        });

        it('cannot be built with a limit above the ceiling, whatever calls it', () => {
            expect(() => new Budget(usdToMicros(5))).toThrow(/at most \$0\.50/);
            expect(() => new Budget(usdToMicros(0.51))).toThrow();
        });

        it('keeps the workflow input from raising it: the description says so and the default is the ceiling', () => {
            const workflow = readFileSync(
                join(
                    __dirname,
                    '../../../../../../.github/workflows/ai-eval.yml',
                ),
                'utf8',
            );
            expect(workflow).toMatch(
                /budget_usd:[\s\S]*?at most 0\.50[\s\S]*?default: "0\.50"/,
            );
        });
    });

    describe('conservative estimate per call', () => {
        it('is the request at 1 token per 2 characters, all at the cache-write rate, plus the full output cap', () => {
            const request = big(100_000);
            const chars = 100_000 + 1 + 2 + 2; // system + user + "[]" tools + "[]" turns
            const expected = costMicros('claude-haiku-5-5', {
                inputTokens: Math.ceil(chars / 2),
                cachedInputTokens: 0,
                cacheWriteInputTokens: Math.ceil(chars / 2),
                outputTokens: 4000,
            });
            expect(estimateCallMicros('claude-haiku-5-5', request)).toBe(
                expected,
            );
            // Haiku with the real corpus size (about 93k characters) stays near a cent, so the $0.01 floor covers it.
            expect(
                estimateCallMicros('claude-haiku-5-5', big(93_000)),
            ).toBeLessThan(10_000);
        });

        it('applies long-context pricing when the input estimate passes the threshold', () => {
            const short = estimateCallMicros('claude-haiku-5-5', big(150_000));
            const long = estimateCallMicros('claude-haiku-5-5', big(250_000));
            // 250k characters is over 100k tokens (the long-context tier); 150k is under it.
            expect(long).toBeGreaterThan(short * 5);
        });

        it('counts tool definitions and earlier turns, not just the prompt', () => {
            const plain = estimateCallMicros('claude-haiku-5-5', big(1000));
            const withTurns = estimateCallMicros('claude-haiku-5-5', {
                ...big(1000),
                turns: [
                    {
                        role: 'tool',
                        toolCallId: 't',
                        content: 'y'.repeat(200_000),
                    },
                ],
            });
            expect(withTurns).toBeGreaterThan(plain);
        });

        // A Haiku-named model priced like an expensive one (the price override the assistant also honours), so these
        // show how the estimate behaves when a call is dear, without calling a model that is not approved.
        const dear = { input: 4, cachedInput: 0.2, cacheWrite: 5, output: 20 };

        it('a call whose estimated cost would pass the limit is refused before it is made', async () => {
            // 50k tokens x $5 + 4000 x $20 per million is about $0.33 estimated.
            const llm = new ScriptedLlm([{ text: 'ok', inputTokens: 60_000 }]);
            const tight = new Budget(usdToMicros(0.2));
            await expect(
                asked(withBudget(llm, tight, dear)),
            ).rejects.toBeInstanceOf(BudgetStopError);
            expect(llm.calls).toBe(0);
            expect(tight.refusedCall).toBe(true);
            expect(tight.stopReason).toMatch(/estimated cost/);
        });

        it('lets a dear call that fits go ahead, then stops before the next, staying under $0.50', async () => {
            const llm = new ScriptedLlm([{ text: 'ok', inputTokens: 60_000 }]);
            const b = new Budget(usdToMicros(0.5));
            const guarded = withBudget(llm, b, dear);
            await asked(guarded);
            expect(b.spentMicros).toBeGreaterThan(usdToMicros(0.2));
            await expect(asked(guarded)).rejects.toBeInstanceOf(
                BudgetStopError,
            );
            expect(llm.calls).toBe(1);
            expect(b.spentMicros).toBeLessThanOrEqual(usdToMicros(0.5));
            expect(b.overBudget).toBe(false);
        });

        it('is best-effort: a call dearer than its estimate can pass the limit, and is then reported as OVER BUDGET', async () => {
            // The estimate for this request is small, but the provider reports far more tokens than estimated.
            const llm = new ScriptedLlm([
                { text: 'ok', inputTokens: 5_000_000 },
            ]);
            const b = new Budget(usdToMicros(0.5));
            await withBudget(llm, b).generate(big(100, 10));
            expect(b.overBudget).toBe(true);
            expect(b.stopped).toBe(true);
        });
    });

    describe('only the approved model can be used', () => {
        it('approves claude-haiku-5-5 exactly and its dated versions (-YYYYMMDD), and nothing else', () => {
            expect(APPROVED_EVAL_MODELS).toEqual(['claude-haiku-5-5']);
            for (const ok of [
                'claude-haiku-5-5',
                'claude-haiku-5-5-20261101',
                'claude-haiku-5-5-20250131',
                'claude-haiku-5-5-20291231',
            ])
                expect(isApprovedModel(ok)).toBe(true);
            for (const no of [
                // arbitrary suffixes
                'claude-haiku-5-5-unexpected',
                'claude-haiku-5-5-test',
                'claude-haiku-5-5-latest',
                'claude-haiku-5-5-',
                'claude-haiku-5-5-20261101-test',
                'claude-haiku-5-5-test-20261101',
                // a different version number, not a suffix of ours
                'claude-haiku-5-50',
                'claude-haiku-5-5x',
                'claude-haiku-5',
                // malformed or impossible dates
                'claude-haiku-5-5-2026110',
                'claude-haiku-5-5-202611011',
                'claude-haiku-5-5-20261301',
                'claude-haiku-5-5-20261132',
                'claude-haiku-5-5-20261100',
                'claude-haiku-5-5-19991101',
                'claude-haiku-5-5-2026-11-01',
                // other models and other casing
                'claude-opus-5-5',
                'claude-sonnet-5-5',
                'Claude-Haiku-5-5',
                'CLAUDE-HAIKU-5-5-20261101',
                ' claude-haiku-5-5',
                'gpt-4o-mini',
                'mystery-model-9',
                '',
            ])
                expect(isApprovedModel(no)).toBe(false);
        });

        it.each([
            'claude-haiku-5-5-unexpected',
            'claude-haiku-5-5-test',
            'claude-haiku-5-50',
        ])(
            'refuses %s before any request (the configured model)',
            async (model) => {
                const llm = new ScriptedLlm([{ text: 'ok' }], model);
                const b = new Budget(usdToMicros(0.5));
                await expect(asked(withBudget(llm, b))).rejects.toBeInstanceOf(
                    BudgetStopError,
                );
                expect(llm.calls).toBe(0);
                expect(b.refusedCall).toBe(true);
            },
        );

        it('accepts a dated version of the approved model as the configured model', async () => {
            const llm = new ScriptedLlm(
                [{ text: 'ok' }],
                'claude-haiku-5-5-20261101',
            );
            await withBudget(llm, new Budget(usdToMicros(0.5))).generate(
                big(100),
            );
            expect(llm.calls).toBe(1);
        });

        it.each([
            'claude-haiku-5-5-unexpected',
            'claude-haiku-5-5-test',
            'claude-haiku-5-50',
        ])(
            'stops the run when the provider says it was answered by %s',
            async (answeredBy) => {
                const odd = {
                    model: 'claude-haiku-5-5',
                    generate: async () => ({
                        text: 'ok',
                        model: answeredBy,
                        usage: {
                            inputTokens: 10,
                            cachedInputTokens: 0,
                            outputTokens: 1,
                        },
                        truncated: false,
                    }),
                    // eslint-disable-next-line require-yield
                    stream: async function* () {
                        throw new Error('not used');
                    },
                };
                const b = new Budget(usdToMicros(0.5));
                await withBudget(odd, b).generate(big(100));
                expect(b.usageUnknown).toBe(true);
                expect(b.stopped).toBe(true);
                expect(b.stopReason).toMatch(/not approved/);
            },
        );

        it('accepts a reply from a dated version of the approved model', async () => {
            const dated = {
                model: 'claude-haiku-5-5',
                generate: async () => ({
                    text: 'ok',
                    model: 'claude-haiku-5-5-20261101',
                    usage: {
                        inputTokens: 10,
                        cachedInputTokens: 0,
                        outputTokens: 1,
                    },
                    truncated: false,
                }),
                // eslint-disable-next-line require-yield
                stream: async function* () {
                    throw new Error('not used');
                },
            };
            const b = new Budget(usdToMicros(0.5));
            await withBudget(dated, b).generate(big(100));
            expect(b.usageUnknown).toBe(false);
            expect(b.stopped).toBe(false);
        });

        it.each([
            'claude-opus-5-5',
            'claude-sonnet-5-5',
            'gpt-4o-mini',
            'mystery-model-9',
        ])(
            'refuses %s before any request, even with a price override',
            async (model) => {
                const llm = new ScriptedLlm([{ text: 'ok' }], model);
                const b = new Budget(usdToMicros(0.5));
                const override = { input: 1, cachedInput: 0.1, output: 5 };
                await expect(
                    asked(withBudget(llm, b, override)),
                ).rejects.toThrow(/is not approved for the evaluation/);
                await expect(
                    withBudget(llm, new Budget(usdToMicros(0.5))).generate(
                        big(10),
                    ),
                ).rejects.toThrow(/not approved/);
                expect(llm.calls).toBe(0);
                expect(b.stopped).toBe(true);
                expect(b.refusedCall).toBe(true);
            },
        );

        it('refuses a streamed call to an unapproved model before any request', async () => {
            const llm = new ScriptedLlm([{ text: 'ok' }], 'claude-opus-5-5');
            const guarded = withBudget(llm, new Budget(usdToMicros(0.5)));
            await expect(async () => {
                for await (const _ of guarded.stream(big(10))) void _;
            }).rejects.toBeInstanceOf(BudgetStopError);
            expect(llm.calls).toBe(0);
        });

        it('rejects a model chosen through environment configuration, before the real client makes any request', async () => {
            // The real adapters, built from configuration the way the command builds them. Nothing is sent: the guard refuses first.
            for (const config of [
                {
                    AI_MODEL: 'claude-opus-5-5',
                    ANTHROPIC_API_KEY: 'placeholder-unused',
                },
                {
                    AI_MODEL: 'claude-sonnet-5-5',
                    ANTHROPIC_API_KEY: 'placeholder-unused',
                },
                { AI_PROVIDER: 'openai', OPENAI_API_KEY: 'placeholder-unused' },
            ]) {
                const client = createLlmClient(new ConfigService(config));
                const b = new Budget(usdToMicros(0.5));
                await expect(
                    withBudget(client, b).generate(big(10)),
                ).rejects.toBeInstanceOf(BudgetStopError);
                expect(b.refusedCall).toBe(true);
                expect(b.calls).toBe(0);
            }
        });

        it('the default configuration (no AI_MODEL) is the approved model', () => {
            const client = createLlmClient(
                new ConfigService({ ANTHROPIC_API_KEY: 'placeholder-unused' }),
            );
            expect(isApprovedModel(client.model)).toBe(true);
        });

        it('an approved model with a price override is allowed and priced by the override', async () => {
            const llm = new ScriptedLlm([{ text: 'ok' }]);
            const b = new Budget(usdToMicros(0.5));
            await withBudget(llm, b, {
                input: 1,
                cachedInput: 0.1,
                output: 5,
            }).generate(big(100));
            expect(llm.calls).toBe(1);
        });

        it('a reply from a model that is not approved stops the run', async () => {
            const odd = {
                model: 'claude-haiku-5-5',
                generate: async () => ({
                    text: 'ok',
                    model: 'claude-opus-5-5',
                    usage: {
                        inputTokens: 10,
                        cachedInputTokens: 0,
                        outputTokens: 1,
                    },
                    truncated: false,
                }),
                // eslint-disable-next-line require-yield
                stream: async function* () {
                    throw new Error('not used');
                },
            };
            const b = new Budget(usdToMicros(0.5));
            await withBudget(odd, b).generate(big(100));
            expect(b.usageUnknown).toBe(true);
            expect(b.stopped).toBe(true);
        });

        it('a model with no known price is also refused when an override is absent (defence in depth)', async () => {
            // Approved by name but unpriced cannot happen with the current table; this checks the guard order: allowlist first.
            const llm = new ScriptedLlm([{ text: 'ok' }], 'mystery-model-9');
            await expect(
                asked(withBudget(llm, new Budget(usdToMicros(0.5)))),
            ).rejects.toThrow(/not approved/);
        });
    });

    describe('wording: best-effort, not a guarantee', () => {
        it('every report says so and names the retry limitation', () => {
            const b = new Budget(usdToMicros(0.5));
            const report = buildReport(
                meta(),
                [],
                [],
                b,
                { input: 0, cached: 0, output: 0 },
                null,
            );
            expect(report.cost.budget.caveat).toMatch(
                /not a billing guarantee/,
            );
            expect(report.cost.budget.caveat).toMatch(
                /retries failed requests \(up to 3 times\)/,
            );
            const md = renderMarkdown(report, null);
            expect(md).toMatch(
                /Budget note: Best-effort protection, not a billing guarantee/,
            );
            expect(md).not.toMatch(/hard stop|worst[- ]case/i);
        });

        it('no budget text in the harness, command or workflow promises a guaranteed cap', () => {
            const files = [
                'eval-harness.ts',
                'eval-runner.ts',
                '../../../../prisma/ai-eval.ts',
                '../../../../../../.github/workflows/ai-eval.yml',
            ];
            for (const file of files) {
                const text = readFileSync(join(__dirname, file), 'utf8');
                expect(text).not.toMatch(
                    /hard stop|worst[- ]case|guaranteed (cap|maximum)|cannot exceed/i,
                );
            }
        });
    });

    describe('over budget after a call', () => {
        it('stops at once, records the amount, and is reported as OVER BUDGET', async () => {
            const b = new Budget(usdToMicros(0.05));
            const cases = [
                byId('vat-platinum'),
                byId('cash-over-10k'),
                byId('quote-validity'),
            ];
            const out = await runCases({
                cases,
                runs: 1,
                budget: b,
                hasReplyStyle: false,
                keepExcerpts: false,
                // The first call turns out far dearer than any estimate: $0.06 against a $0.05 limit.
                ask: async () => {
                    b.record(usdToMicros(0.06));
                    return reply();
                },
            });
            expect(b.overBudget).toBe(true);
            expect(b.overByMicros).toBe(usdToMicros(0.01));
            expect(out.results.map((r) => r.verdict)).toEqual([
                'PASS',
                'SKIPPED',
                'SKIPPED',
            ]);
            expect(out.results[1].actual.join(' ')).toMatch(/OVER BUDGET/);
            const report = buildReport(
                meta(),
                out.results,
                cases,
                b,
                out.tokens,
                null,
            );
            expect(report.cost.budget).toMatchObject({
                overBudget: true,
                overByUsd: 0.01,
                stopped: true,
            });
            expect(renderMarkdown(report, null)).toMatch(
                /\*\*OVER BUDGET\.\*\*/,
            );
        });
    });

    describe('usage that cannot be established', () => {
        const stopped = async (llm: ScriptedLlm) => {
            const b = new Budget(usdToMicros(0.5));
            const guarded = withBudget(llm, b);
            await guarded.generate(big(100)).catch(() => undefined);
            return { b, guarded, llm };
        };

        it('stops the run when a call fails without reporting usage (it may have been billed)', async () => {
            const { b, guarded, llm } = await stopped(
                new ScriptedLlm([{ fail: 'unavailable' }, { text: 'ok' }]),
            );
            expect(b.usageUnknown).toBe(true);
            expect(b.stopReason).toMatch(/Usage unknown/);
            await expect(guarded.generate(big(100))).rejects.toBeInstanceOf(
                BudgetStopError,
            );
            expect(llm.calls).toBe(1);
        });

        it('does not treat a rate limit or a setup error as possible spend', async () => {
            const { b } = await stopped(
                new ScriptedLlm([{ fail: 'rate_limited' }]),
            );
            expect(b.usageUnknown).toBe(false);
            expect(b.stopped).toBe(false);
        });

        it('counts a failed call that reports its usage, and does not call it unknown', async () => {
            const failing = {
                model: 'claude-haiku-5-5',
                generate: async () => {
                    throw new LlmError('unavailable', 'cut off', {
                        usage: {
                            inputTokens: 1000,
                            cachedInputTokens: 0,
                            outputTokens: 20,
                        },
                        model: 'claude-haiku-5-5',
                    });
                },
                stream: async function* () {
                    yield* [];
                },
            };
            const b = new Budget(usdToMicros(0.5));
            await withBudget(failing, b)
                .generate(big(100))
                .catch(() => undefined);
            expect(b.spentMicros).toBeGreaterThan(0);
            expect(b.usageUnknown).toBe(false);
        });

        it('stops on an unexpected error from the provider call (network, SDK)', async () => {
            const broken = {
                model: 'claude-haiku-5-5',
                generate: async () => {
                    throw new Error('socket hang up');
                },
                stream: async function* () {
                    yield* [];
                },
            };
            const b = new Budget(usdToMicros(0.5));
            await withBudget(broken, b)
                .generate(big(100))
                .catch(() => undefined);
            expect(b.usageUnknown).toBe(true);
        });

        it('stops when a stream is abandoned before it reports usage', async () => {
            const b = new Budget(usdToMicros(0.5));
            const guarded = withBudget(new ScriptedLlm([{ text: 'ok' }]), b);
            for await (const event of guarded.stream(big(100))) {
                if (event.type === 'delta') break;
            }
            expect(b.usageUnknown).toBe(true);
        });

        it('records the case as ERROR, skips the rest with the reason, and reports usage unknown', async () => {
            const b = new Budget(usdToMicros(0.5));
            const cases = [byId('vat-platinum'), byId('cash-over-10k')];
            const out = await runCases({
                cases,
                runs: 1,
                budget: b,
                hasReplyStyle: false,
                keepExcerpts: false,
                ask: async () => {
                    // What the guarded model client does when a call fails without usage.
                    b.markUnknown(
                        'a provider call failed without reporting usage',
                    );
                    throw new LlmError('unavailable', 'upstream cut off');
                },
            });
            expect(out.results.map((r) => r.verdict)).toEqual([
                'ERROR',
                'SKIPPED',
            ]);
            expect(out.results[1].actual.join(' ')).toMatch(/Usage unknown/);
            const report = buildReport(
                meta(),
                out.results,
                cases,
                b,
                out.tokens,
                null,
            );
            expect(report.cost.budget.usageUnknown).toBe(true);
            expect(renderMarkdown(report, null)).toMatch(
                /\*\*USAGE UNKNOWN\.\*\*/,
            );
        });
    });
});
