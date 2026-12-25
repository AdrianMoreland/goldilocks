import {
    Body,
    Controller,
    Get,
    HttpCode,
    Param,
    ParseIntPipe,
    Post,
    Put,
    Req,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type {
    RulesOverview,
    RuleVersionDetail,
} from '@goldilocks/shared-types';
import {
    RequiresAnyPermission,
    RequiresPermission,
} from '../../common/decorators/permission.decorator';
import { PublishRuleDraftDto, SaveRuleDraftDto } from '../../common/dto/dtos';
import type { RequestWithUser } from '../../common/guards/jwt-auth.guard';
import { RulesService } from './rules.service';

/** The sales rules of the Rules hub (F-53): versions, one draft at a time, publish and roll back. */
@ApiTags('rules')
@ApiBearerAuth()
@Controller('rules')
export class RulesController {
    constructor(private readonly service: RulesService) {}

    @Get()
    @RequiresAnyPermission('page.rules', 'rules.edit', 'rules.publish')
    @ApiOperation({
        summary: 'The version in force, the draft and the history',
    })
    overview(): Promise<RulesOverview> {
        return this.service.overview();
    }

    @Get('versions/:version')
    @RequiresAnyPermission('page.rules', 'rules.edit', 'rules.publish')
    @ApiOperation({ summary: 'One version with its rules' })
    version(
        @Param('version', ParseIntPipe) version: number,
    ): Promise<RuleVersionDetail> {
        return this.service.version(version);
    }

    @Put('draft')
    @RequiresPermission('rules.edit')
    @ApiOperation({ summary: 'Save the draft' })
    saveDraft(
        @Body() body: SaveRuleDraftDto,
        @Req() req: RequestWithUser,
    ): Promise<RuleVersionDetail> {
        return this.service.saveDraft(body, req.user.email);
    }

    @Post('draft/publish')
    @HttpCode(200)
    @RequiresPermission('rules.publish')
    @ApiOperation({ summary: 'Publish the draft' })
    publish(
        @Body() body: PublishRuleDraftDto,
        @Req() req: RequestWithUser,
    ): Promise<RuleVersionDetail> {
        return this.service.publish(body, req.user.email);
    }

    @Post('versions/:version/rollback')
    @HttpCode(200)
    @RequiresPermission('rules.publish')
    @ApiOperation({ summary: 'Take a published version out of use' })
    rollBack(
        @Param('version', ParseIntPipe) version: number,
        @Req() req: RequestWithUser,
    ): Promise<RuleVersionDetail> {
        return this.service.rollBack(version, req.user.email);
    }
}
