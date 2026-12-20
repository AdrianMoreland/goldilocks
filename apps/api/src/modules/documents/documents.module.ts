import { Module } from '@nestjs/common';
import { DocumentsController } from './documents.controller';
import { DocumentsService } from './documents.service';
import { AuthModule } from '../auth/auth.module';
import { AuditLogModule } from '../audit-log/audit-log.module';
import { PrismaModule } from '../../infrastructure/prisma/prisma.module';

@Module({
    imports: [AuthModule, PrismaModule, AuditLogModule],
    controllers: [DocumentsController],
    providers: [DocumentsService],
})
export class DocumentsModule {}
