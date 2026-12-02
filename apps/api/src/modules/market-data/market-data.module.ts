import { Module } from '@nestjs/common';

import { MarketDataController } from './market-data.controller';
import { MarketDataService } from './market-data.service';

import { AuthModule } from '../auth/auth.module';
import { ProductsModule } from '../products/products.module';
import { MetalsModule } from '../metals/metals.module';
import { PrismaModule } from '../../infrastructure/prisma/prisma.module';
import { IntradaySpotService } from './intraday-spot.service';

@Module({
    imports: [
        AuthModule, // needed by JwtAuthGuard/RolesGuard on the admin endpoints
        ProductsModule,
        MetalsModule,
        PrismaModule,
    ],
    controllers: [MarketDataController],
    providers: [MarketDataService, IntradaySpotService],
    exports: [MarketDataService, IntradaySpotService],
})
export class MarketDataModule {}
