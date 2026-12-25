import { Module } from '@nestjs/common';
import { PrismaModule } from '../../infrastructure/prisma/prisma.module';
import { AuditLogModule } from '../audit-log/audit-log.module';
import { AuthModule } from '../auth/auth.module';
import { RulesController } from './rules.controller';
import { RulesService } from './rules.service';

@Module({
    imports: [AuthModule, PrismaModule, AuditLogModule],
    controllers: [RulesController],
    providers: [RulesService],
})
export class RulesModule {}
