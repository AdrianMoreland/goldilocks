import { Module } from '@nestjs/common';
import { PrismaModule } from '../../infrastructure/prisma/prisma.module';
import { MetalsModule } from '../metals/metals.module';
import { ProductsModule } from '../products/products.module';
import { TradeService } from '../trade/trade.service';
import { NotebookController } from './notebook.controller';
import { NotebookService } from './notebook.service';
import { NotebookLinksController } from './notebook-links.controller';
import { NotebookLinksService } from './notebook-links.service';
import { PermissionsModule } from '../permissions/permissions.module';

/** A person's own notes, to-dos and saved quotes (F-59). Prices come from TradeService. */
@Module({
    imports: [PrismaModule, MetalsModule, ProductsModule, PermissionsModule],
    controllers: [NotebookController, NotebookLinksController],
    providers: [NotebookService, NotebookLinksService, TradeService],
    exports: [NotebookService],
})
export class NotebookModule {}
