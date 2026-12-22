import { Module } from '@nestjs/common';
import { PrismaModule } from '../../infrastructure/prisma/prisma.module';
import { MetalsModule } from '../metals/metals.module';
import { ProductsModule } from '../products/products.module';
import { TradeService } from '../trade/trade.service';
import { NotebookController } from './notebook.controller';
import { NotebookService } from './notebook.service';

/** A person's own notes, to-dos and saved quotes (F-59). Prices come from TradeService. */
@Module({
    imports: [PrismaModule, MetalsModule, ProductsModule],
    controllers: [NotebookController],
    providers: [NotebookService, TradeService],
})
export class NotebookModule {}
