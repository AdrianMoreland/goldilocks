import 'dotenv/config';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ConfigService } from '@nestjs/config';
import { parseKbDocument, type KbDocument } from '@goldilocks/shared-types';
import { createLlmClient } from '../src/infrastructure/llm/llm.module';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service';
import { AiSettings } from '../src/modules/ai/ai.settings';
import type { AnswerCacheService } from '../src/modules/ai/answer-cache.service';
import { AskService } from '../src/modules/ai/ask.service';
import { ReplyStyleService } from '../src/modules/ai/reply-style.service';
import type { AuditLogService } from '../src/modules/audit-log/audit-log.service';
import { costMicros } from '../src/modules/ai/cost.calculator';
import type { QuestionLogService } from '../src/modules/ai/question-log.service';
import type { QuotaService } from '../src/modules/ai/quota.service';
import {
    GOLDEN_QUESTIONS,
    type GoldenCase,
} from '../src/modules/ai/eval/golden-questions';
import { fixtureMarketData } from '../src/modules/ai/eval/price-fixture';
import { buildPrompt } from '../src/modules/ai/prompt-builder';
import {
    FullCorpusContext,
    type SopContextProvider,
} from '../src/modules/ai/sop-context.provider';
import { FindProductPricesTool } from '../src/modules/ai/tools/find-product-prices.tool';
import { GetSpotTool } from '../src/modules/ai/tools/get-spot.tool';
import { ToolRegistry } from '../src/modules/ai/tools/tool.registry';
import { KnowledgeService } from '../src/modules/knowledge/knowledge.service';

/**
 * Runs the golden questions through the REAL model and the approved SOPs in
 * the database, and reports which ones behave. It spends a few cents of the
 * model budget (AI_PROVIDER, default Anthropic) (about 14 short calls), so it only runs when asked:
 *
 *   pnpm --filter api ai:eval             # every case
 *   pnpm --filter api ai:eval cash-over   # cases whose id contains the text
 *   pnpm --filter api ai:eval --sops-from-files   # no database: the approved SOPs in docs/sops
 *
 * Built by hand rather than through Nest's container: it only needs Prisma,
 * the SOPs and the model. The quota, answer cache and question log are
 * deliberately switched off here: a test run must not use up anyone's daily
 * allowance, be answered from a cache (it would test nothing), or write rows.
 */

const noQuota = {
    acquire: async () => ({ release: async () => undefined }),
} as unknown as QuotaService;
const noCache = {
    get: async () => null,
    put: async () => undefined,
} as unknown as AnswerCacheService;
const noLog = {
    record: async () => undefined,
    spentSince: async () => 0,
} as unknown as QuestionLogService;
const EVAL_ACTOR = { id: 'ai-eval', email: 'ai-eval' };

function check(
    golden: GoldenCase,
    response: Awaited<ReturnType<AskService['ask']>>,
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

/** The approved SOPs as the repository has them, for a run without database access. */
async function approvedSopsFromFiles(): Promise<KbDocument[]> {
    const dir = join(__dirname, '../../../docs/sops');
    const names = (await readdir(dir)).filter((n) => n.endsWith('.md')).sort();
    const docs: KbDocument[] = [];
    for (const name of names) {
        const parsed = parseKbDocument(await readFile(join(dir, name), 'utf8'));
        if (!parsed.ok) {
            console.warn(`Skipped ${name}: ${parsed.errors.join('; ')}`);
            continue;
        }
        const { frontmatter: fm, body } = parsed.doc;
        if (fm.status !== 'approved') continue;
        docs.push({
            slug: fm.slug,
            title: fm.title,
            category: fm.category,
            jurisdiction: fm.jurisdiction,
            owner: fm.owner,
            status: fm.status,
            visibility: 'ie_only',
            version: fm.version,
            contentUpdatedOn: fm.updatedAt,
            updatedAt: new Date(`${fm.updatedAt}T00:00:00.000Z`).toISOString(),
            markdown: body,
        });
    }
    // The database serves them by slug, and the prompt must be built in the same order.
    return docs.sort((a, b) => a.slug.localeCompare(b.slug));
}

async function main() {
    // Running this script is the explicit opt-in to spend tokens.
    process.env.AI_ENABLED = 'true';
    process.env.NODE_ENV = 'production'; // PrismaService logs every query in development

    const args = process.argv.slice(2);
    const fromFiles = args.includes('--sops-from-files');
    const runsAt = args.indexOf('--runs');
    const runs = runsAt >= 0 ? Number(args[runsAt + 1]) : 1;
    if (!Number.isInteger(runs) || runs < 1) {
        console.error('--runs needs a whole number of at least 1.');
        process.exit(1);
    }
    const minRateAt = args.indexOf('--min-rate');
    // The share of runs each case must pass; 1 (every run) unless told otherwise.
    const minRate = minRateAt >= 0 ? Number(args[minRateAt + 1]) : 1;
    if (!(minRate > 0 && minRate <= 1)) {
        console.error('--min-rate needs a number above 0 and at most 1.');
        process.exit(1);
    }
    const flagValues = new Set(
        [runsAt, minRateAt].filter((at) => at >= 0).map((at) => args[at + 1]),
    );
    const filter = args.find(
        (arg) => !arg.startsWith('--') && !flagValues.has(arg),
    );
    const matching = GOLDEN_QUESTIONS.filter(
        (golden) => !filter || golden.id.includes(filter),
    );
    if (matching.length === 0) {
        console.error(`No golden question id contains "${filter}".`);
        process.exit(1);
    }

    const config = new ConfigService();
    const prisma = fromFiles ? null : new PrismaService(config);
    await prisma?.$connect();
    // Cases that check the reply-style guide only make sense when one is saved.
    const styleRow = await prisma?.companySetting.findUnique({
        where: { key: 'ai.replyStyle' },
    });
    const hasStyle = Boolean(styleRow);
    const cases = matching.filter((golden) => {
        if (golden.needsStyle && !hasStyle) {
            console.log(
                `SKIP  ${golden.id}  (needs the reply-style guide; no "ai.replyStyle" setting present)`,
            );
            return false;
        }
        return true;
    });
    const sops: SopContextProvider = prisma
        ? new FullCorpusContext(
              new KnowledgeService(prisma),
              // The saved reply style is part of the prompt, so the needsStyle cases test it.
              // load() never writes, so the audit log is not needed here.
              new ReplyStyleService(prisma, null as unknown as AuditLogService),
          )
        : {
              load: async () => buildPrompt(await approvedSopsFromFiles()),
          };

    try {
        const llm = createLlmClient(config);
        const settings = new AiSettings(config);
        // The real price tools over a fixed catalogue: matching and totals are exercised, and the expected figures are known.
        const market = fixtureMarketData();
        const tools = new ToolRegistry([
            new GetSpotTool(market),
            new FindProductPricesTool(market),
        ]);
        const service = new AskService(
            llm,
            sops,
            settings,
            noQuota,
            noCache,
            noLog,
            tools,
        );

        let failed = 0;
        let inputTokens = 0;
        let cachedTokens = 0;
        let outputTokens = 0;
        let micros = 0;
        let corpus = '';

        console.log(
            `Model: ${llm.model}${fromFiles ? ' (SOPs from docs/sops, not the database)' : ''}\n`,
        );

        // How many runs each case passed, so repeated runs show a pass rate per case instead of one lucky or unlucky pass.
        const passes = new Map<string, number>(cases.map((c) => [c.id, 0]));
        const quiet = runs > 1;

        for (let run = 1; run <= runs; run += 1) {
            let failedThisRun = 0;
            for (const golden of cases) {
                try {
                    const response = await service.ask(
                        {
                            question: golden.question,
                            mode: golden.mode ?? 'procedures',
                            spotOverrides: golden.spotOverrides,
                        },
                        EVAL_ACTOR,
                    );
                    const problems = check(golden, response);
                    inputTokens += response.usage.inputTokens;
                    cachedTokens += response.usage.cachedInputTokens;
                    outputTokens += response.usage.outputTokens;
                    micros += costMicros(
                        response.model,
                        response.usage,
                        settings.priceOverride,
                    );
                    corpus = `${response.corpus.documents} approved SOPs, corpus ${response.corpus.hash}`;

                    if (problems.length === 0) {
                        passes.set(golden.id, (passes.get(golden.id) ?? 0) + 1);
                    } else {
                        failedThisRun += 1;
                    }
                    // A repeated run prints only what failed; a single run prints every case.
                    if (!quiet || problems.length > 0) {
                        console.log(
                            `${problems.length === 0 ? 'PASS' : 'FAIL'}  ${golden.id}  [${response.mode} ${response.status}${response.toolsUsed.length ? `, ${response.toolsUsed.join('+')}` : ''}, ${response.latencyMs} ms]${quiet ? `  (run ${run})` : ''}`,
                        );
                        console.log(`      Q: ${golden.question}`);
                        console.log(
                            `      A: ${response.answer.replace(/\s+/g, ' ').slice(0, 280)}`,
                        );
                        if (response.notes) {
                            console.log(
                                `      notes: ${response.notes.replace(/\s+/g, ' ').slice(0, 200)}`,
                            );
                        }
                        for (const warning of response.warnings)
                            console.log(`      ⚠ ${warning}`);
                        for (const problem of problems)
                            console.log(`      ✗ ${problem}`);
                        console.log('');
                    }
                } catch (error) {
                    failedThisRun += 1;
                    console.log(
                        `FAIL  ${golden.id}  threw: ${error instanceof Error ? error.message : String(error)}${quiet ? `  (run ${run})` : ''}\n`,
                    );
                }
            }
            failed += failedThisRun;
            if (quiet) {
                console.log(
                    `--- run ${run}/${runs}: ${cases.length - failedThisRun}/${cases.length} passed\n`,
                );
            }
        }

        if (quiet) {
            console.log('Pass rate per case:');
            for (const golden of cases) {
                const rate = (passes.get(golden.id) ?? 0) / runs;
                console.log(
                    `  ${rate < minRate ? 'BELOW' : 'ok   '}  ${golden.id}  ${passes.get(golden.id)}/${runs}`,
                );
            }
        }
        const below = cases.filter(
            (golden) => (passes.get(golden.id) ?? 0) / runs < minRate,
        );
        console.log(
            quiet
                ? `${cases.length - below.length}/${cases.length} cases at or above a ${Math.round(minRate * 100)}% pass rate over ${runs} runs - ${corpus}`
                : `${cases.length - failed}/${cases.length} passed - ${corpus}`,
        );
        console.log(
            `Tokens: ${inputTokens} in (${cachedTokens} cached), ${outputTokens} out - about $${(micros / 1_000_000).toFixed(4)}`,
        );
        process.exitCode = below.length === 0 ? 0 : 1;
    } finally {
        await prisma?.$disconnect();
    }
}

main().catch((error) => {
    console.error(error);
    process.exit(1);
});
