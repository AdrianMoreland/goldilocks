import { Controller, Get, Header } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Public } from '../../common/decorators/public.decorator';
import { PublicCatalogService } from './public-catalog.service';
import type { PublicCatalog } from '@goldilocks/shared-types';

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
    @Throttle({ default: { limit: 60, ttl: 60_000 } })
    @Header('Cache-Control', 'public, max-age=15')
    @Get('catalog')
    getCatalog(): Promise<PublicCatalog> {
        return this.service.getCatalog();
    }
}
