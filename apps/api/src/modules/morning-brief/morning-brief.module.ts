import { Module } from '@nestjs/common';
import { PrismaModule } from '../../infrastructure/prisma/prisma.module';
import { MetalsModule } from '../metals/metals.module';
import { NewsModule } from '../news/news.module';
import { NotebookModule } from '../notebook/notebook.module';
import { OrdersModule } from '../orders/orders.module';
import { PermissionsModule } from '../permissions/permissions.module';
import { MorningBriefController } from './morning-brief.controller';
import { MorningBriefService } from './morning-brief.service';

@Module({
    imports: [
        PrismaModule,
        PermissionsModule,
        MetalsModule,
        NewsModule,
        OrdersModule,
        NotebookModule,
    ],
    controllers: [MorningBriefController],
    providers: [MorningBriefService],
})
export class MorningBriefModule {}
