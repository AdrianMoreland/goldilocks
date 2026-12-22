import {
    Body,
    Controller,
    Delete,
    Get,
    HttpCode,
    Param,
    ParseIntPipe,
    Patch,
    Post,
    Req,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type {
    NotebookContact,
    NotebookCustomer,
    NotebookNote,
    NotebookQuote,
    NotebookSearchResponse,
    NotebookTask,
    NotebookTodayResponse,
} from '@goldilocks/shared-types';
import { RequiresCapability } from '../../common/decorators/capability.decorator';
import { RequiresPermission } from '../../common/decorators/permission.decorator';
import type { RequestWithUser } from '../../common/guards/jwt-auth.guard';
import {
    NotebookContactLookupDto,
    NotebookCustomerLookupDto,
    NotebookNoteCreateDto,
    NotebookNoteUpdateDto,
    NotebookQuoteCreateDto,
    NotebookRepriceRequestDto,
    NotebookSearchRequestDto,
    NotebookTaskUpdateDto,
} from '../../common/dto/dtos';
import { NotebookService } from './notebook.service';

/**
 * The signed-in person's own notebook. The author always comes from the session. Routes carry numeric ids only;
 * anything about a customer travels in a POST body.
 */
@ApiTags('notebook')
@ApiBearerAuth()
@Controller('notebook')
@RequiresPermission('page.notebook')
export class NotebookController {
    constructor(private readonly service: NotebookService) {}

    @Post('notes')
    @ApiOperation({ summary: 'Start a note' })
    create(
        @Body() body: NotebookNoteCreateDto,
        @Req() req: RequestWithUser,
    ): Promise<NotebookNote> {
        return this.service.create(req.user, body);
    }

    @Post('notes/search')
    @HttpCode(200)
    @ApiOperation({ summary: 'Own notes, newest first, with filters' })
    search(
        @Body() body: NotebookSearchRequestDto,
        @Req() req: RequestWithUser,
    ): Promise<NotebookSearchResponse> {
        return this.service.search(req.user, body);
    }

    @Get('notes/:id')
    @ApiOperation({ summary: 'One note with its to-dos and quotes' })
    get(
        @Param('id', ParseIntPipe) id: number,
        @Req() req: RequestWithUser,
    ): Promise<NotebookNote> {
        return this.service.get(req.user, id);
    }

    @Patch('notes/:id')
    @ApiOperation({ summary: 'Save changes to a note' })
    update(
        @Param('id', ParseIntPipe) id: number,
        @Body() body: NotebookNoteUpdateDto,
        @Req() req: RequestWithUser,
    ): Promise<NotebookNote> {
        return this.service.update(req.user, id, body);
    }

    @Delete('notes/:id')
    @HttpCode(204)
    @ApiOperation({ summary: 'Delete a note and everything on it' })
    remove(
        @Param('id', ParseIntPipe) id: number,
        @Req() req: RequestWithUser,
    ): Promise<void> {
        return this.service.remove(req.user, id);
    }

    @Patch('tasks/:id')
    @ApiOperation({ summary: 'Tick, retime or reword one to-do' })
    updateTask(
        @Param('id', ParseIntPipe) id: number,
        @Body() body: NotebookTaskUpdateDto,
        @Req() req: RequestWithUser,
    ): Promise<NotebookTask> {
        return this.service.updateTask(req.user, id, body);
    }

    @Get('today')
    @ApiOperation({
        summary: 'Open to-dos, open collections and unanswered quotes',
    })
    today(@Req() req: RequestWithUser): Promise<NotebookTodayResponse> {
        return this.service.today(req.user);
    }

    @Post('notes/:id/quotes')
    @RequiresCapability('pricingWorkbook')
    @RequiresPermission('page.dashboard')
    @ApiOperation({ summary: 'Price and save a quote as a new version' })
    createQuote(
        @Param('id', ParseIntPipe) id: number,
        @Body() body: NotebookQuoteCreateDto,
        @Req() req: RequestWithUser,
    ): Promise<NotebookQuote> {
        return this.service.createQuote(req.user, id, body);
    }

    @Post('quotes/:id/reprice')
    @RequiresCapability('pricingWorkbook')
    @RequiresPermission('page.dashboard')
    @ApiOperation({ summary: 'Price a saved quote again, keeping the old one' })
    reprice(
        @Param('id', ParseIntPipe) id: number,
        @Body() body: NotebookRepriceRequestDto,
        @Req() req: RequestWithUser,
    ): Promise<NotebookQuote> {
        return this.service.reprice(req.user, id, body);
    }

    @Post('quotes/:id/sent')
    @HttpCode(200)
    @ApiOperation({ summary: 'Record that a saved quote was copied or sent' })
    markSent(
        @Param('id', ParseIntPipe) id: number,
        @Req() req: RequestWithUser,
    ): Promise<NotebookQuote> {
        return this.service.markSent(req.user, id);
    }

    @Post('contacts/lookup')
    @HttpCode(200)
    @ApiOperation({ summary: 'Own contacts with this phone number or email' })
    findContacts(
        @Body() body: NotebookContactLookupDto,
        @Req() req: RequestWithUser,
    ): Promise<NotebookContact[]> {
        return this.service.findContacts(req.user, body);
    }

    @Post('customers/lookup')
    @HttpCode(200)
    @ApiOperation({
        summary: 'Customers by name: name, last order and open orders only',
    })
    findCustomers(
        @Body() body: NotebookCustomerLookupDto,
    ): Promise<NotebookCustomer[]> {
        return this.service.findCustomers(body.q);
    }
}
