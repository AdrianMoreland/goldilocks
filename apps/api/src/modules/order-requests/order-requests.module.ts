import { Module } from '@nestjs/common';
import { PrismaModule } from '../../infrastructure/prisma/prisma.module';
import { AuditLogModule } from '../audit-log/audit-log.module';
import { AuthModule } from '../auth/auth.module';
import { PublicCatalogModule } from '../public-catalog/public-catalog.module';
import { OrderRequestsStaffController } from './order-requests-staff.controller';
import { OrderRequestsStaffService } from './order-requests-staff.service';
import { OrderRequestsController } from './order-requests.controller';
import { OrderRequestsService } from './order-requests.service';

@Module({
    imports: [AuthModule, PrismaModule, AuditLogModule, PublicCatalogModule],
    controllers: [OrderRequestsController, OrderRequestsStaffController],
    providers: [OrderRequestsService, OrderRequestsStaffService],
})
export class OrderRequestsModule {}
