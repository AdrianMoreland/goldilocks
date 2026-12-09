import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AiUnansweredReport } from '@goldilocks/shared-types';
import { Roles } from '../../common/decorators/roles.decorator';
import { AiUnansweredQueryDto } from '../../common/dto/dtos';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { QuestionLogService } from './question-log.service';

/** Admin-only: what the assistant could not answer. Class-level guards, so a new route cannot forget them. */
@ApiTags('ai')
@Controller('admin/ai')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('admin')
@ApiBearerAuth()
export class UnansweredReportController {
    constructor(private readonly questionLog: QuestionLogService) {}

    @Get('unanswered')
    @ApiOperation({
        summary: 'Questions the assistant refused or could not cite',
        description:
            'Newest first, paged, with counts per ISO week for the last 8 weeks. Email and WhatsApp requests show the mode and message length only, never the text.',
    })
    unanswered(
        @Query() query: AiUnansweredQueryDto,
    ): Promise<AiUnansweredReport> {
        return this.questionLog.unanswered(query);
    }
}
