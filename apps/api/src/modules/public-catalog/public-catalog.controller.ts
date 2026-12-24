import { Controller, Get, Header, HttpCode, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Public } from '../../common/decorators/public.decorator';
import { PublicCatalogService } from './public-catalog.service';
import type { PublicCatalog } from '@goldilocks/shared-types';
import { MINUTE_MS } from '../../common/utils/durations';

@ApiTags('public')
@Controller('public')
export class PublicCatalogController {
    constructor(private readonly service: PublicCatalogService) {}

    @ApiOperation({
        summary: 'Public shop catalogue',
        description:
            'Active products with indicative sell prices and spot, for the public site. No login. Prices are null while the spot feed is stale.',
    })
    @Public()
    @Throttle({ default: { limit: 60, ttl: MINUTE_MS } })
    @Header(
        'Cache-Control',
        'public, max-age=15, s-maxage=45, stale-while-revalidate=60',
    )
    @Get('catalog')
    getCatalog(): Promise<PublicCatalog> {
        return this.service.getCatalog();
    }

    @ApiOperation({
        summary: 'Refresh shop prices',
        description:
            'For the shop while the price refresh job is paused. Fetches live prices only when they are stale and no shop refresh ran in the last 10 minutes; otherwise returns the current catalogue.',
    })
    @Public()
    @Throttle({ default: { limit: 3, ttl: MINUTE_MS } })
    @HttpCode(200)
    @Post('catalog/refresh')
    refreshCatalog(): Promise<PublicCatalog> {
        return this.service.refresh();
    }
}
