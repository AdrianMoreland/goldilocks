import {
    Body,
    Controller,
    Get,
    HttpCode,
    Param,
    ParseIntPipe,
    Post,
    Req,
    UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { CollectionCheck } from '@goldilocks/shared-types';
import { RequiresPermission } from '../../common/decorators/permission.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import type { RequestWithUser } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { SetCollectionCheckRequestDto } from '../../common/dto/dtos';
import { CollectionsService } from './collections.service';

/** Bag-ready ticks for the collections board. Same access as the orders they belong to. */
@ApiTags('collections')
@ApiBearerAuth()
@Controller('collections')
@UseGuards(JwtAuthGuard, RolesGuard)
@RequiresPermission('page.orders')
export class CollectionsController {
    constructor(private readonly service: CollectionsService) {}

    @Get('checks')
    @ApiOperation({ summary: 'Ticks on orders not yet collected' })
    list(): Promise<CollectionCheck[]> {
        return this.service.list();
    }

    @Post(':id/checks')
    @HttpCode(200)
    @ApiOperation({ summary: 'Tick or untick one bag-ready check' })
    set(
        @Param('id', ParseIntPipe) id: number,
        @Body() body: SetCollectionCheckRequestDto,
        @Req() req: RequestWithUser,
    ): Promise<CollectionCheck[]> {
        return this.service.set(id, body, req.user.email);
    }
}
