import { Module } from '@nestjs/common';
import { DocumentsController } from './documents.controller';
import { DocumentsService } from './documents.service';
import { CertificateImportService } from './import/certificate-import.service';
import { RecapImportService } from './import/recap-import.service';
import { DocumentDetectService } from './import/document-detect.service';
import { PdfTextReader } from './import/pdf-text';
import {
    BcFollowUpsController,
    InvoiceCorrectionsController,
} from './invoice-corrections.controller';
import { InvoiceCorrectionsService } from './invoice-corrections.service';
import { AuthModule } from '../auth/auth.module';
import { AuditLogModule } from '../audit-log/audit-log.module';
import { PrismaModule } from '../../infrastructure/prisma/prisma.module';

@Module({
    imports: [AuthModule, PrismaModule, AuditLogModule],
    controllers: [
        DocumentsController,
        InvoiceCorrectionsController,
        BcFollowUpsController,
    ],
    providers: [
        DocumentsService,
        InvoiceCorrectionsService,
        CertificateImportService,
        RecapImportService,
        DocumentDetectService,
        PdfTextReader,
    ],
})
export class DocumentsModule {}
