import { Module } from '@nestjs/common';
import { PrismaModule } from '../../infrastructure/prisma/prisma.module';
import { PublicCatalogModule } from '../public-catalog/public-catalog.module';
import { OrderRequestsController } from './order-requests.controller';
import { OrderRequestsService } from './order-requests.service';

@Module({
    imports: [PrismaModule, PublicCatalogModule],
    controllers: [OrderRequestsController],
    providers: [OrderRequestsService],
})
export class OrderRequestsModule {}
