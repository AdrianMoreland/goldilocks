import { Controller, Get, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { MorningBrief } from '@goldilocks/shared-types';
import { RequiresPermission } from '../../common/decorators/permission.decorator';
import type { RequestWithUser } from '../../common/guards/jwt-auth.guard';
import { MorningBriefService } from './morning-brief.service';

@ApiTags('morning-brief')
@ApiBearerAuth()
@RequiresPermission('page.morning-brief')
@Controller('morning-brief')
export class MorningBriefController {
    constructor(private readonly service: MorningBriefService) {}

    @Get()
    @ApiOperation({
        summary:
            'Spot, headlines, collections and tasks, each only if the person may see it',
    })
    get(@Req() req: RequestWithUser): Promise<MorningBrief> {
        return this.service.brief(req.user);
    }
}
