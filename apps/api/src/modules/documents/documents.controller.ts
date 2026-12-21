import {
    Body,
    Controller,
    Get,
    HttpCode,
    Param,
    ParseIntPipe,
    Post,
    Req,
    Res,
    StreamableFile,
    UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import type {
    CertificateImportResponse,
    DocumentDetectResponse,
    CertificateLookupResponse,
    DocumentListResponse,
    RecapImportResponse,
    RecapLookupResponse,
} from '@goldilocks/shared-types';
import { RequiresPermission } from '../../common/decorators/permission.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import type { RequestWithUser } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import {
    CertificateLookupRequestDto,
    CertificateReadyDto,
    RecapLookupRequestDto,
    RecapReadyDto,
} from '../../common/dto/dtos';
import { DocumentsService, type GeneratedDocument } from './documents.service';
import { CertificateImportService } from './import/certificate-import.service';
import { RecapImportService } from './import/recap-import.service';
import { DocumentDetectService } from './import/document-detect.service';
import { readPdfBody } from './pdf-body';

function sendPdf(res: Response, doc: GeneratedDocument): StreamableFile {
    res.set({
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="${doc.filename}"`,
        'Cache-Control': 'no-store',
    });
    return new StreamableFile(Buffer.from(doc.bytes));
}

/**
 * Customer documents (PDF). Needs the Documents page and, to make or fetch a PDF, the generate permission as well.
 * These routes return only what a document needs and never reuse the customer or invoice list routes, so holding
 * `documents.generate` is not a way to browse customers.
 */
@ApiTags('documents')
@ApiBearerAuth()
@Controller('documents')
@UseGuards(JwtAuthGuard, RolesGuard)
@RequiresPermission('page.documents')
export class DocumentsController {
    constructor(
        private readonly documents: DocumentsService,
        private readonly imports: CertificateImportService,
        private readonly recapImports: RecapImportService,
        private readonly detector: DocumentDetectService,
    ) {}

    @Get()
    @RequiresPermission('documents.generate')
    @ApiOperation({
        summary: 'The 50 most recent documents (no customer names).',
    })
    list(): Promise<DocumentListResponse> {
        return this.documents.list();
    }

    @Post('certificate/lookup')
    @HttpCode(200)
    @RequiresPermission('documents.generate')
    @ApiOperation({
        summary:
            'First draft of a verification statement from an invoice number.',
    })
    lookup(
        @Body() body: CertificateLookupRequestDto,
    ): Promise<CertificateLookupResponse> {
        return this.documents.lookupCertificate(body.invoiceRef, new Date());
    }

    @Post('detect')
    @HttpCode(200)
    @RequiresPermission('documents.generate')
    @ApiOperation({
        summary:
            'What an uploaded PDF is: number, type, name and line count (PDF, 5 MB). The file is read and not stored.',
    })
    async detect(@Req() req: RequestWithUser): Promise<DocumentDetectResponse> {
        return this.detector.detect(req.user.email, await readPdfBody(req));
    }

    @Post('certificate/import')
    @HttpCode(200)
    @RequiresPermission('documents.generate')
    @ApiOperation({
        summary:
            'First draft of a verification statement from an uploaded invoice or sales order (PDF, 5 MB). The file is read and not stored.',
    })
    async importCertificate(
        @Req() req: RequestWithUser,
    ): Promise<CertificateImportResponse> {
        return this.imports.importCertificate(
            req.user.email,
            await readPdfBody(req),
            new Date(),
        );
    }

    @Post('recap/import')
    @HttpCode(200)
    @RequiresPermission('documents.generate')
    @ApiOperation({
        summary:
            'First draft of a holdings recap from an uploaded invoice or sales order (PDF, 5 MB). The file is read and not stored.',
    })
    async importRecap(
        @Req() req: RequestWithUser,
    ): Promise<RecapImportResponse> {
        return this.recapImports.importRecap(
            req.user.email,
            await readPdfBody(req),
        );
    }

    @Post('certificate')
    @HttpCode(200)
    @RequiresPermission('documents.generate')
    @ApiOperation({
        summary: 'Make the verification statement PDF from the reviewed draft.',
    })
    async certificate(
        @Body() body: CertificateReadyDto,
        @Req() req: RequestWithUser,
        @Res({ passthrough: true }) res: Response,
    ): Promise<StreamableFile> {
        return sendPdf(
            res,
            await this.documents.generateCertificate(req.user.email, body),
        );
    }

    @Post('recap/lookup')
    @HttpCode(200)
    @RequiresPermission('documents.generate')
    @ApiOperation({
        summary:
            'Purchase lines of one customer for a holdings recap, from invoice numbers.',
    })
    recapLookup(
        @Body() body: RecapLookupRequestDto,
    ): Promise<RecapLookupResponse> {
        return this.documents.lookupRecap(body);
    }

    @Post('recap')
    @HttpCode(200)
    @RequiresPermission('documents.generate')
    @ApiOperation({
        summary: 'Make the holdings recap PDF from the approved lots and spot.',
    })
    async recap(
        @Body() body: RecapReadyDto,
        @Req() req: RequestWithUser,
        @Res({ passthrough: true }) res: Response,
    ): Promise<StreamableFile> {
        return sendPdf(
            res,
            await this.documents.generateRecap(req.user.email, body),
        );
    }

    @Get(':id/download')
    @RequiresPermission('documents.generate')
    @ApiOperation({ summary: 'Make the PDF again from a stored record.' })
    async download(
        @Param('id', ParseIntPipe) id: number,
        @Req() req: RequestWithUser,
        @Res({ passthrough: true }) res: Response,
    ): Promise<StreamableFile> {
        return sendPdf(res, await this.documents.download(req.user.email, id));
    }
}
