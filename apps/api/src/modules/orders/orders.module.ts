import { Module } from '@nestjs/common';
import {
    HandoverController,
    OrdersController,
    SheetTasksController,
} from './orders.controller';
import { OrdersService } from './orders.service';
import { CollectionsController } from './collections.controller';
import { CollectionsService } from './collections.service';
import { SheetTasksService } from './sheet-tasks.service';
import { AuthModule } from '../auth/auth.module';
import { PrismaModule } from '../../infrastructure/prisma/prisma.module';
import { AuditLogModule } from '../audit-log/audit-log.module';

@Module({
    imports: [AuthModule, PrismaModule, AuditLogModule],
    controllers: [
        OrdersController,
        SheetTasksController,
        HandoverController,
        CollectionsController,
    ],
    providers: [OrdersService, SheetTasksService, CollectionsService],
    exports: [OrdersService, SheetTasksService, CollectionsService],
})
export class OrdersModule {}
