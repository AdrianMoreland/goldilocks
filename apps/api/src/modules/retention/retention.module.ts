import { Module } from '@nestjs/common';
import { PrismaModule } from '../../infrastructure/prisma/prisma.module';
import { RetentionService } from './retention.service';

/** Daily pruning of fetch_attempts, read notifications and (opt-in) the audit log. */
@Module({
    imports: [PrismaModule],
    providers: [RetentionService],
})
export class RetentionModule {}
