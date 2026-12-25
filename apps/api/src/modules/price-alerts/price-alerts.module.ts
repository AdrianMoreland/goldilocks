import { Module } from '@nestjs/common';
import { PrismaModule } from '../../infrastructure/prisma/prisma.module';
import { AuthModule } from '../auth/auth.module';
import { PermissionsModule } from '../permissions/permissions.module';
import { PriceAlertsController } from './price-alerts.controller';
import { PriceAlertsService } from './price-alerts.service';

@Module({
    imports: [PrismaModule, AuthModule, PermissionsModule],
    controllers: [PriceAlertsController],
    providers: [PriceAlertsService],
    exports: [PriceAlertsService], // MetalsModule checks the alerts after it stores a price
})
export class PriceAlertsModule {}
