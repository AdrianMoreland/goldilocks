import { Module } from '@nestjs/common';
import { PrismaModule } from '../../infrastructure/prisma/prisma.module';
import { AuditLogModule } from '../audit-log/audit-log.module';
import { AuthModule } from '../auth/auth.module';
import { MessageTemplatesController } from './message-templates.controller';
import { MessageTemplatesService } from './message-templates.service';

@Module({
    imports: [AuthModule, PrismaModule, AuditLogModule],
    controllers: [MessageTemplatesController],
    providers: [MessageTemplatesService],
})
export class MessageTemplatesModule {}
