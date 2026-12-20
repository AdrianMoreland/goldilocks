import type { ConfigService } from '@nestjs/config';
import type { ReplyStyle } from '@goldilocks/shared-types';
import { buildPrompt } from '../prompt-builder';
import type { LlmPort } from '../../../infrastructure/llm/llm.port';
import { AiSettings } from '../ai.settings';
import type { AnswerCacheService } from '../answer-cache.service';
import { AskService } from '../ask.service';
import type { QuestionLogService } from '../question-log.service';
import type { QuotaService } from '../quota.service';
import type { SopContextProvider } from '../sop-context.provider';
import { FindProductPricesTool } from '../tools/find-product-prices.tool';
import { GetSpotTool } from '../tools/get-spot.tool';
import { ToolRegistry } from '../tools/tool.registry';
import { fixtureMarketData, type CatalogueVariant } from './price-fixture';
import { approvedSopsFromFiles } from './sop-files';

// A test run must not use up anyone's daily allowance, be answered from a cache (it would test nothing),
// or write rows: so the quota, answer cache and question log are switched off here, and only here.
const noQuota = {
    acquire: () => Promise.resolve({ release: () => Promise.resolve() }),
} as unknown as QuotaService;
const noCache = {
    get: () => Promise.resolve(null),
    put: () => Promise.resolve(),
} as unknown as AnswerCacheService;
const noLog = {
    record: () => Promise.resolve(),
    spentSince: () => Promise.resolve(0),
} as unknown as QuestionLogService;

export const EVAL_ACTOR = { id: 'ai-eval', email: 'ai-eval' };

/**
 * The REAL AskService, prompt builder, answer interpreter, figure check and price tools, over the approved
 * SOPs read from the repository's files and the synthetic price catalogue. No database, no credentials
 * beyond the model's own key. Nothing here re-implements assistant behaviour.
 */
export function buildEvalAssistant(
    llm: LlmPort,
    config: ConfigService,
    /** The private reply-style guide, from a local file the person supplies; absent in a plain run. */
    style: ReplyStyle | null = null,
    /** A named change to the fixture catalogue, for a case about a row that cannot be quoted. */
    catalogue?: CatalogueVariant,
): { service: AskService; settings: AiSettings } {
    const settings = new AiSettings(config);
    const market = fixtureMarketData(new Date(), catalogue);
    const tools = new ToolRegistry([
        new GetSpotTool(market),
        new FindProductPricesTool(market),
    ]);
    const sops: SopContextProvider = {
        load: async () => buildPrompt(await approvedSopsFromFiles(), style),
    };
    const service = new AskService(
        llm,
        sops,
        settings,
        noQuota,
        noCache,
        noLog,
        tools,
    );
    return { service, settings };
}
