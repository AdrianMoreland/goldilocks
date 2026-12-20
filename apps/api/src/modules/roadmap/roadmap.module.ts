import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { PrismaModule } from '../../infrastructure/prisma/prisma.module';
import { AuditLogModule } from '../audit-log/audit-log.module';
import { GithubModule } from '../../infrastructure/github/github.module';
import { RoadmapController } from './roadmap.controller';
import { RoadmapQueueService } from './roadmap-queue.service';
import { RoadmapQueueTokenController } from './roadmap-queue-token.controller';
import { ROADMAP_WRITER } from './roadmap-writer';
import { RoadmapScopeService } from './roadmap-scope.service';
import { RoadmapCron } from './roadmap.cron';

@Module({
    imports: [
        AuthModule, // JwtAuthGuard / RolesGuard
        PrismaModule,
        AuditLogModule,
        GithubModule,
    ],
    controllers: [
        RoadmapController,
        RoadmapQueueTokenController,
    ],
    providers: [
        RoadmapScopeService,
        RoadmapQueueService,
        { provide: ROADMAP_WRITER, useExisting: RoadmapQueueService },
        RoadmapCron,
    ],
})
export class RoadmapModule {}
