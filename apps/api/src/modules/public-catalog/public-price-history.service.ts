import { Injectable } from '@nestjs/common';
import type {
    HistoricSpot,
    MetalType,
    PublicPriceHistory,
} from '@goldilocks/shared-types';
import { HistoricSpotService } from '../metals/historic-spot.service';

/**
 * A metal's past closes for the public site. It reads the stored series the dashboard chart uses (cached there, so
 * visitors do not reach the database or the price feed) and passes on the date and the euro close, nothing else.
 */
@Injectable()
export class PublicPriceHistoryService {
    constructor(private readonly historicSpots: HistoricSpotService) {}

    private inFlight: Promise<HistoricSpot[]> | null = null;

    async getHistory(metal: MetalType): Promise<PublicPriceHistory> {
        // Single flight: a burst on a cold cache shares one read.
        this.inFlight ??= this.historicSpots.getHistoricSpots().finally(() => {
            this.inFlight = null;
        });
        const rows = await this.inFlight;
        return {
            metal,
            points: rows
                .filter((r) => r.metalType === metal && r.priceEur > 0)
                .map((r) => ({
                    date: r.timestamp.slice(0, 10),
                    eurPerOz: Math.round(r.priceEur * 100) / 100,
                })),
        };
    }
}
