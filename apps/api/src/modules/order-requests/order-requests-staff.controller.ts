import {
    Body,
    Controller,
    Get,
    Param,
    ParseIntPipe,
    Patch,
    Req,
    UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { createZodDto } from 'nestjs-zod';
import {
    UpdateOrderRequestSchema,
    type StaffOrderRequest,
    type StaffOrderRequestList,
} from '@goldilocks/shared-types';
import { RequiresPermission } from '../../common/decorators/permission.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import type { RequestWithUser } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { OrderRequestsStaffService } from './order-requests-staff.service';

class UpdateOrderRequestDto extends createZodDto(UpdateOrderRequestSchema) {}

/** The staff queue for website order requests. Holds customers' contact details. */
@ApiTags('order-requests')
@ApiBearerAuth()
@Controller('order-requests')
@UseGuards(JwtAuthGuard, RolesGuard)
@RequiresPermission('page.order-requests')
export class OrderRequestsStaffController {
    constructor(private readonly service: OrderRequestsStaffService) {}

    @Get()
    @ApiOperation({ summary: 'Website order requests, newest first' })
    list(): Promise<StaffOrderRequestList> {
        return this.service.list();
    }

    @Patch(':id')
    @ApiOperation({ summary: 'Set the status or the staff note' })
    update(
        @Param('id', ParseIntPipe) id: number,
        @Body() body: UpdateOrderRequestDto,
        @Req() req: RequestWithUser,
    ): Promise<StaffOrderRequest> {
        return this.service.update(id, body, req.user.email);
    }
}
