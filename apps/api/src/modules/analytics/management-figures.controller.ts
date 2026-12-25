import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { ManagementFigures } from '@goldilocks/shared-types';
import { RequiresCapability } from '../../common/decorators/capability.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { ManagementFiguresQueryDto } from '../../common/dto/dtos';
import { ManagementFiguresService } from './management-figures.service';

/** Figures per branch and per person, so admins only. Read-only. */
@ApiTags('analytics')
@ApiBearerAuth()
@RequiresCapability('pricingWorkbook')
@Roles('admin')
@Controller('analytics/management')
export class ManagementFiguresController {
    constructor(private readonly figures: ManagementFiguresService) {}

    @Get()
    @ApiOperation({
        summary:
            'One month: volume, margin and conversion by branch, product and person (admin)',
    })
    month(
        @Query() { month }: ManagementFiguresQueryDto,
    ): Promise<ManagementFigures> {
        return this.figures.month(month);
    }
}
