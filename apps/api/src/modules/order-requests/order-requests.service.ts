import { BadRequestException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type {
    CreateOrderRequest,
    OrderRequestResponse,
} from '@goldilocks/shared-types';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { PublicCatalogService } from '../public-catalog/public-catalog.service';

/** Money is held to the cent, as the shop's cart adds it up. */
const toCents = (value: number) => Math.round(value * 100) / 100;

@Injectable()
export class OrderRequestsService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly catalog: PublicCatalogService,
        private readonly config: ConfigService,
    ) {}

    /** Off unless the server setting is exactly "true". */
    private get savingEnabled(): boolean {
        return this.config.get<string>('ORDER_REQUESTS_ENABLED') === 'true';
    }

    async create(request: CreateOrderRequest): Promise<OrderRequestResponse> {
        if (!this.savingEnabled)
            return { stored: false, reference: null, indicativeTotal: null };

        // The shop's own catalogue: the prices the customer was shown, from the pricing engine. Old prices get the
        // shop's on-demand refresh first (at most one feed call every 10 minutes); still old means no order.
        const { products, asOf, stale } = await this.catalog.refresh();
        if (stale)
            throw new BadRequestException(
                'Prices are delayed, so a request cannot be taken right now.',
            );
        const byId = new Map(products.map((p) => [p.id, p]));
        const lines = request.lines.map(({ productId, quantity }) => {
            const product = byId.get(productId);
            if (
                !product ||
                product.availability === 'unavailable' ||
                product.sellPrice === null
            )
                throw new BadRequestException(
                    'A product in the request cannot be ordered right now.',
                );
            return {
                productId,
                name: product.name,
                quantity,
                unitPrice: product.sellPrice,
                lineTotal: toCents(product.sellPrice * quantity),
            };
        });
        const indicativeTotal = toCents(
            lines.reduce((sum, l) => sum + l.lineTotal, 0),
        );

        // Named one by one, so only what the request page collects is ever kept. A repeated reference is a 409.
        const { reference, name, email, phone, branch, notes, paymentMethod } =
            request;
        await this.prisma.orderRequest.create({
            data: {
                reference,
                name,
                email,
                phone,
                branch,
                notes,
                paymentMethod,
                lines,
                indicativeTotal,
                spotAsOf: new Date(asOf),
                pricesStale: stale,
            },
        });
        return { stored: true, reference, indicativeTotal };
    }
}
