import {
    Body,
    Controller,
    Get,
    HttpCode,
    Param,
    ParseIntPipe,
    Post,
    Req,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type {
    NotebookClosedQuotes,
    NotebookColleague,
    NotebookNoteLinks,
    NotebookRequestedItem,
    NotebookStockResponse,
    NotebookTarget,
} from '@goldilocks/shared-types';
import { RequiresCapability } from '../../common/decorators/capability.decorator';
import { RequiresPermission } from '../../common/decorators/permission.decorator';
import type { RequestWithUser } from '../../common/guards/jwt-auth.guard';
import {
    NotebookHandOverDto,
    NotebookStockRequestDto,
} from '../../common/dto/dtos';
import { NotebookLinksService } from './notebook-links.service';

/** The Notebook's links to the rest of the app. The author always comes from the session. */
@ApiTags('notebook')
@ApiBearerAuth()
@Controller('notebook')
@RequiresPermission('page.notebook')
export class NotebookLinksController {
    constructor(private readonly service: NotebookLinksService) {}

    @Post('stock')
    @HttpCode(200)
    @RequiresPermission('feature.stock-levels')
    @RequiresCapability('pricingWorkbook')
    @ApiOperation({ summary: 'Stock for the products on a note' })
    stock(
        @Body() body: NotebookStockRequestDto,
        @Req() req: RequestWithUser,
    ): Promise<NotebookStockResponse> {
        return this.service.stock(req.user, body.productIds);
    }

    @Get('requested')
    @RequiresPermission('feature.stock-levels')
    @RequiresCapability('pricingWorkbook')
    @ApiOperation({ summary: 'Products on own notes that are not in stock' })
    requested(@Req() req: RequestWithUser): Promise<NotebookRequestedItem[]> {
        return this.service.requestedOutOfStock(req.user);
    }

    @Get('notes/:id/links')
    @ApiOperation({ summary: "The linked customer's open and last orders" })
    links(
        @Param('id', ParseIntPipe) id: number,
        @Req() req: RequestWithUser,
    ): Promise<NotebookNoteLinks> {
        return this.service.links(req.user, id);
    }

    @Post('quotes/close-paid')
    @HttpCode(200)
    @ApiOperation({ summary: 'Mark own quotes the trade sheet shows as paid' })
    closePaid(@Req() req: RequestWithUser): Promise<NotebookClosedQuotes> {
        return this.service.closePaidQuotes(req.user);
    }

    @Get('colleagues')
    @ApiOperation({ summary: 'Who a note can be handed to' })
    colleagues(@Req() req: RequestWithUser): Promise<NotebookColleague[]> {
        return this.service.colleagues(req.user);
    }

    @Post('notes/:id/hand-over')
    @HttpCode(204)
    @ApiOperation({ summary: 'Give a note to a colleague' })
    handOver(
        @Param('id', ParseIntPipe) id: number,
        @Body() body: NotebookHandOverDto,
        @Req() req: RequestWithUser,
    ): Promise<void> {
        return this.service.handOver(req.user, id, body.toUserId);
    }

    @Get('targets')
    @ApiOperation({ summary: 'Own target prices against the latest spot' })
    targets(@Req() req: RequestWithUser): Promise<NotebookTarget[]> {
        return this.service.targets(req.user);
    }
}
