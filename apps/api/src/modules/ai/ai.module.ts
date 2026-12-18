import { PermissionsModule } from '../permissions/permissions.module';
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { LlmModule } from '../../infrastructure/llm/llm.module';
import { MarketDataModule } from '../market-data/market-data.module';
import { PrismaModule } from '../../infrastructure/prisma/prisma.module';
import { RedisModule } from '../../infrastructure/redis/redis.module';
import { AuditLogModule } from '../audit-log/audit-log.module';
import { AuthModule } from '../auth/auth.module';
import { KnowledgeModule } from '../knowledge/knowledge.module';
import { AiController } from './ai.controller';
import { UnansweredReportController } from './unanswered-report.controller';
import { AskStreamResponder } from './ask-stream.responder';
import { AiRetentionService } from './ai-retention.service';
import { AiSettings } from './ai.settings';
import { AnswerCacheService } from './answer-cache.service';
import { AskService } from './ask.service';
import { QuestionLogService } from './question-log.service';
import { ReplyStyleService } from './reply-style.service';
import { QuotaService } from './quota.service';
import { FullCorpusContext, SOP_CONTEXT } from './sop-context.provider';
import { AI_TOOLS } from './tools/ai-tool.port';
import { FindProductPricesTool } from './tools/find-product-prices.tool';
import { GetBranchTool } from './tools/get-branch.tool';
import { GetSpotTool } from './tools/get-spot.tool';
import { ToolRegistry } from './tools/tool.registry';

/**
 * The internal AI assistant (roadmap 1.5; plan in docs/AI-AGENT-PLAN.md).
 * Depends on Knowledge (to read approved SOPs) and on the LLM port; nothing
 * depends on it except the admin overview, which reads today's spend. Owns the ai_question_logs and ai_answer_cache tables and the
 * per-user limits; the price/branch tools join here in phase 3.
 */
@Module({
    imports: [
        AuditLogModule,
        AuthModule, // needed by JwtAuthGuard/RolesGuard
        ConfigModule,
        KnowledgeModule,
        LlmModule,
        MarketDataModule,
        PermissionsModule, // AiController checks drafting access per request
        PrismaModule,
        RedisModule,
    ],
    controllers: [AiController, UnansweredReportController],
    // The admin overview shows today's spend against the daily limit.
    exports: [AiSettings, QuestionLogService],
    providers: [
        AskService,
        AskStreamResponder,
        AiSettings,
        QuotaService,
        ReplyStyleService,
        AnswerCacheService,
        QuestionLogService,
        AiRetentionService,
        GetSpotTool,
        FindProductPricesTool,
        GetBranchTool,
        // One entry per tool: adding a tool is writing its class and listing it here.
        {
            provide: AI_TOOLS,
            useFactory: (
                spot: GetSpotTool,
                prices: FindProductPricesTool,
                branch: GetBranchTool,
            ) => [spot, prices, branch],
            inject: [GetSpotTool, FindProductPricesTool, GetBranchTool],
        },
        ToolRegistry,
        { provide: SOP_CONTEXT, useClass: FullCorpusContext },
    ],
})
export class AiModule {}
