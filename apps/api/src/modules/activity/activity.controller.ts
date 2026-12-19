import {
    Body,
    Controller,
    Get,
    HttpCode,
    Param,
    ParseUUIDPipe,
    Post,
    Query,
    Req,
    UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type {
    ActivityOverview,
    ActivityPersonDetail,
} from '@goldilocks/shared-types';
import {
    JwtAuthGuard,
    type RequestWithUser,
} from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import {
    AnySignedInUser,
    Roles,
} from '../../common/decorators/roles.decorator';
import { ActivityBatchDto, AnalyticsQueryDto } from '../../common/dto/dtos';
import { ActivityService, type ActivityViewer } from './activity.service';

/** The person behind a request: the real admin while they "view as" someone else. */
export const actorOf = (req: RequestWithUser) => req.realUser ?? req.user;

/** The app reports page views, client-side actions and active time here. Any signed-in person. */
@ApiTags('activity')
@ApiBearerAuth()
@Controller('activity')
export class ActivityController {
    constructor(private readonly activity: ActivityService) {}

    @AnySignedInUser()
    @Post()
    @HttpCode(204)
    @ApiOperation({
        summary:
            'Record a batch of page views, actions and active seconds for the signed-in person',
    })
    async record(
        @Req() req: RequestWithUser,
        @Body() body: ActivityBatchDto,
    ): Promise<void> {
        await this.activity.record(actorOf(req).id, body);
    }
}

/** Admin Console, Activity tab. Admins only (class-level guards, like the rest of /admin). */
@ApiTags('admin')
@Controller('admin/activity')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('admin')
@ApiBearerAuth()
export class AdminActivityController {
    constructor(private readonly activity: ActivityService) {}

    private viewer(req: RequestWithUser): ActivityViewer {
        const me = actorOf(req);
        return { id: me.id, email: me.email };
    }

    @Get()
    @ApiOperation({
        summary: 'Who uses the app, when, where and what they do, for a range',
    })
    overview(
        @Req() req: RequestWithUser,
        @Query() { preset }: AnalyticsQueryDto,
    ): Promise<ActivityOverview> {
        return this.activity.overview(preset, this.viewer(req));
    }

    @Get('people/:id')
    @ApiOperation({
        summary: "One person's activity for a range, plus their last 12 months",
    })
    person(
        @Req() req: RequestWithUser,
        @Param('id', ParseUUIDPipe) id: string,
        @Query() { preset }: AnalyticsQueryDto,
    ): Promise<ActivityPersonDetail> {
        return this.activity.person(id, preset, this.viewer(req));
    }
}
