import { Controller, Get, Header, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { ZodValidationPipe } from 'nestjs-zod';
import {
    PublicPriceHistoryQuerySchema,
    type PublicPriceHistory,
    type PublicPriceHistoryQuery,
} from '@goldilocks/shared-types';
import { Public } from '../../common/decorators/public.decorator';
import { MINUTE_MS } from '../../common/utils/durations';
import { PublicPriceHistoryService } from './public-price-history.service';

@ApiTags('public')
@Controller('public')
export class PublicPriceHistoryController {
    constructor(private readonly service: PublicPriceHistoryService) {}

    @ApiOperation({
        summary: 'Past market closes of one metal',
        description:
            'Stored closing spot prices in euro per troy ounce, for the public site. No login.',
    })
    @Public()
    @Throttle({ default: { limit: 30, ttl: MINUTE_MS } })
    @Header(
        'Cache-Control',
        'public, max-age=900, s-maxage=3600, stale-while-revalidate=3600',
    )
    @Get('price-history')
    getHistory(
        @Query(new ZodValidationPipe(PublicPriceHistoryQuerySchema))
        query: PublicPriceHistoryQuery,
    ): Promise<PublicPriceHistory> {
        return this.service.getHistory(query.metal);
    }
}
