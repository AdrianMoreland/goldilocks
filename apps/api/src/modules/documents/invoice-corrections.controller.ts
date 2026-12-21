import {
    Body,
    Controller,
    Get,
    HttpCode,
    Param,
    ParseIntPipe,
    PayloadTooLargeException,
    Post,
    Req,
    Res,
    StreamableFile,
    UnsupportedMediaTypeException,
    UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import type {
    BcFollowUpListResponse,
    InvoiceCorrectionState,
} from '@goldilocks/shared-types';
import { RequiresPermission } from '../../common/decorators/permission.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import type { RequestWithUser } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { CorrectionRequestDto } from '../../common/dto/dtos';
import { MAX_PDF_BYTES } from './correction/pdf-doc';
import { InvoiceCorrectionsService } from './invoice-corrections.service';

/** Reads the request body as PDF bytes, stopping as soon as it passes the cap. */
async function readPdfBody(req: Request): Promise<Buffer> {
    if (!req.is('application/pdf')) {
        throw new UnsupportedMediaTypeException(
            'Send the invoice as application/pdf.',
        );
    }
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const chunk of req as AsyncIterable<Buffer>) {
        size += chunk.length;
        if (size > MAX_PDF_BYTES) {
            throw new PayloadTooLargeException('The file is larger than 5 MB.');
        }
        chunks.push(chunk);
    }
    return Buffer.concat(chunks);
}

/**
 * Corrections to issued invoices. The most sensitive documents route: it needs the Documents page and the
 * correct-invoice permission, checked on the server.
 */
@ApiTags('documents')
@ApiBearerAuth()
@Controller('documents/invoice-corrections')
@UseGuards(JwtAuthGuard, RolesGuard)
@RequiresPermission('page.documents')
export class InvoiceCorrectionsController {
    constructor(private readonly corrections: InvoiceCorrectionsService) {}

    @Post()
    @HttpCode(200)
    @RequiresPermission('documents.correct-invoice')
    @ApiOperation({
        summary:
            'Upload an issued invoice PDF (5 MB, PDF only). A new invoice number is stored as version 0.',
    })
    async upload(@Req() req: RequestWithUser): Promise<InvoiceCorrectionState> {
        return this.corrections.upload(req.user.email, await readPdfBody(req));
    }

    @Get(':invoiceNo')
    @RequiresPermission('documents.correct-invoice')
    @ApiOperation({
        summary: 'Where an invoice stands: its lines and versions.',
    })
    state(
        @Param('invoiceNo') invoiceNo: string,
    ): Promise<InvoiceCorrectionState> {
        return this.corrections.state(invoiceNo);
    }

    @Post(':invoiceNo/apply')
    @HttpCode(200)
    @RequiresPermission('documents.correct-invoice')
    @ApiOperation({
        summary:
            'Apply wording edits to the latest version. 409 if the version moved; 422 if anything but wording would change.',
    })
    apply(
        @Param('invoiceNo') invoiceNo: string,
        @Body() body: CorrectionRequestDto,
        @Req() req: RequestWithUser,
    ): Promise<InvoiceCorrectionState> {
        return this.corrections.apply(req.user.email, invoiceNo, body);
    }

    @Get(':invoiceNo/versions/:version/download')
    @RequiresPermission('documents.correct-invoice')
    @ApiOperation({ summary: 'Download one stored version as a PDF.' })
    async download(
        @Param('invoiceNo') invoiceNo: string,
        @Param('version', ParseIntPipe) version: number,
        @Req() req: RequestWithUser,
        @Res({ passthrough: true }) res: Response,
    ): Promise<StreamableFile> {
        const file = await this.corrections.download(
            req.user.email,
            invoiceNo,
            version,
        );
        res.set({
            'Content-Type': 'application/pdf',
            'Content-Disposition': `attachment; filename="${file.filename}"`,
            'Cache-Control': 'no-store',
        });
        return new StreamableFile(Buffer.from(file.bytes));
    }
}

/** The "fix it in Business Central too" list. Same permissions as the corrections themselves. */
@ApiTags('documents')
@ApiBearerAuth()
@Controller('documents/bc-follow-ups')
@UseGuards(JwtAuthGuard, RolesGuard)
@RequiresPermission('page.documents')
export class BcFollowUpsController {
    constructor(private readonly corrections: InvoiceCorrectionsService) {}

    @Get()
    @RequiresPermission('documents.correct-invoice')
    @ApiOperation({
        summary: 'Corrections still to be made in Business Central.',
    })
    list(): Promise<BcFollowUpListResponse> {
        return this.corrections.followUps();
    }

    @Post(':id/done')
    @HttpCode(200)
    @RequiresPermission('documents.correct-invoice')
    @ApiOperation({ summary: 'Tick a follow-up as done in Business Central.' })
    done(
        @Param('id', ParseIntPipe) id: number,
        @Req() req: RequestWithUser,
    ): Promise<BcFollowUpListResponse> {
        return this.corrections.markDone(req.user.email, id);
    }
}
