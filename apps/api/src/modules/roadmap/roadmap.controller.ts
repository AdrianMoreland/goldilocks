import {
    Body,
    Controller,
    Get,
    Inject,
    Post,
    Req,
    UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import {
    ApiBearerAuth,
    ApiOperation,
    ApiResponse,
    ApiTags,
} from '@nestjs/swagger';
import {
    JwtAuthGuard,
    type RequestWithUser,
} from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import {
    RoadmapQueueAppendedDto,
    RoadmapQueueListDto,
    RoadmapQueueRequestDto,
    RoadmapScopeDto,
    RoadmapScopeRefreshDto,
} from '../../common/dto/dtos';
import { RoadmapQueueService } from './roadmap-queue.service';
import { ROADMAP_WRITER, type RoadmapWriter } from './roadmap-writer';
import { RoadmapScopeService } from './roadmap-scope.service';
import { MINUTE_MS } from '../../common/utils/durations';

@ApiTags('roadmap')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('admin')
@Controller('roadmap')
export class RoadmapController {
    constructor(
        private readonly scope: RoadmapScopeService,
        private readonly queue: RoadmapQueueService,
        @Inject(ROADMAP_WRITER) private readonly writer: RoadmapWriter,
    ) {}

    @Get('queue')
    @ApiOperation({
        summary:
            'Notes queued from the app or the phone, waiting for a laptop session to file them (admin)',
    })
    @ApiResponse({ status: 200, type: RoadmapQueueListDto })
    queueList() {
        return this.queue.list();
    }

    @Post('queue')
    @Throttle({ default: { limit: 20, ttl: MINUTE_MS } })
    @ApiOperation({
        summary:
            'Queue a note. It becomes a dated line in the roadmap inbox at the next laptop session (admin)',
    })
    @ApiResponse({ status: 201, type: RoadmapQueueAppendedDto })
    queueAppend(@Body() body: RoadmapQueueRequestDto) {
        return this.writer.append({ text: body.text, source: 'web' });
    }

    @Get('scope')
    @ApiOperation({
        summary:
            'The roadmap kept as scope files in the roadmap repository, as last pulled (admin)',
    })
    @ApiResponse({ status: 200, type: RoadmapScopeDto })
    scopeGet() {
        return this.scope.get();
    }

    @Post('scope/refresh')
    @Throttle({ default: { limit: 6, ttl: MINUTE_MS } })
    @ApiOperation({
        summary:
            'Pull the scope files from the roadmap repository and store them (admin, read only on GitHub)',
    })
    @ApiResponse({ status: 201, type: RoadmapScopeRefreshDto })
    scopeRefresh(@Req() req: RequestWithUser) {
        return this.scope.refresh(req.user.email);
    }
}
