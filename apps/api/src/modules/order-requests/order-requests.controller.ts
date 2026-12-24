import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { createZodDto } from 'nestjs-zod';
import {
    CreateOrderRequestSchema,
    type OrderRequestResponse,
} from '@goldilocks/shared-types';
import { Public } from '../../common/decorators/public.decorator';
import { OrderRequestsService } from './order-requests.service';

class CreateOrderRequestDto extends createZodDto(CreateOrderRequestSchema) {}

/** Requests allowed from one address in ten minutes. */
export const ORDER_REQUEST_LIMIT = 5;

@ApiTags('public')
@Controller('public')
export class OrderRequestsController {
    constructor(private readonly service: OrderRequestsService) {}

    @ApiOperation({
        summary: 'Send a website order request',
        description:
            'No login. The server prices every line. Stores nothing and answers stored: false unless ORDER_REQUESTS_ENABLED is "true". No email, no payment.',
    })
    @Public()
    @Throttle({ default: { limit: ORDER_REQUEST_LIMIT, ttl: 600_000 } })
    @HttpCode(200)
    @Post('order-requests')
    create(@Body() body: CreateOrderRequestDto): Promise<OrderRequestResponse> {
        return this.service.create(body);
    }
}
