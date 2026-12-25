import {
    Body,
    Controller,
    Delete,
    Get,
    HttpCode,
    Param,
    ParseIntPipe,
    Post,
    Req,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { CompetitorNote } from '@goldilocks/shared-types';
import { RequiresCapability } from '../../common/decorators/capability.decorator';
import { RequiresPermission } from '../../common/decorators/permission.decorator';
import { CreateCompetitorNoteDto } from '../../common/dto/dtos';
import type { RequestWithUser } from '../../common/guards/jwt-auth.guard';
import { CompetitorNotesService } from './competitor-notes.service';

/** Competitor price notes, on the Analytics Market tab and behind the same permissions. */
@ApiTags('analytics')
@ApiBearerAuth()
@RequiresCapability('pricingWorkbook')
@RequiresPermission('page.analytics')
@Controller('analytics/competitor-notes')
export class CompetitorNotesController {
    constructor(private readonly notes: CompetitorNotesService) {}

    @Get()
    @RequiresPermission('analytics.market')
    @ApiOperation({ summary: 'Noted competitor prices, newest first' })
    list(@Req() req: RequestWithUser): Promise<CompetitorNote[]> {
        return this.notes.list(req.user);
    }

    @Post()
    @RequiresPermission('analytics.market')
    @ApiOperation({ summary: 'Note a competitor price' })
    create(
        @Req() req: RequestWithUser,
        @Body() body: CreateCompetitorNoteDto,
    ): Promise<CompetitorNote> {
        return this.notes.create(req.user, body);
    }

    @Delete(':id')
    @RequiresPermission('analytics.market')
    @HttpCode(204)
    @ApiOperation({ summary: 'Remove a competitor price note' })
    async remove(
        @Req() req: RequestWithUser,
        @Param('id', ParseIntPipe) id: number,
    ): Promise<void> {
        await this.notes.remove(req.user, id);
    }
}
