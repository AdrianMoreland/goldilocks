import {
    BadRequestException,
    Injectable,
    Logger,
    NotFoundException,
} from '@nestjs/common';
import {
    PRICE_ALERT_MAX_PER_PERSON,
    capabilitiesFor,
    type CapabilitySubject,
    type CreatePriceAlert,
    type PriceAlert,
    type PriceAlertDirection,
} from '@goldilocks/shared-types';
import type { MetalType } from '../../../prisma/generated/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { PermissionsService } from '../permissions/permissions.service';
import { NotificationsService } from '../settings/notifications.service';

/** A price crossing back and forth raises one alert an hour at most. */
const REPEAT_GAP_MS = 60 * 60_000;

export interface StoredSpot {
    metalType: MetalType;
    priceEur: number;
    timestamp: Date;
}

const euro = new Intl.NumberFormat('en-IE', {
    style: 'currency',
    currency: 'EUR',
});
const metalName = (m: MetalType) => m.charAt(0) + m.slice(1).toLowerCase();

export function crossed(
    direction: PriceAlertDirection,
    threshold: number,
    previous: number,
    next: number,
): boolean {
    return direction === 'above'
        ? previous < threshold && next >= threshold
        : previous > threshold && next <= threshold;
}

/**
 * A person's own thresholds on spot prices (F-11). It only reads stored prices: it never calls the vendor and
 * never touches the price cron.
 */
@Injectable()
export class PriceAlertsService {
    private readonly logger = new Logger(PriceAlertsService.name);

    constructor(
        private readonly prisma: PrismaService,
        private readonly permissions: PermissionsService,
        private readonly notifications: NotificationsService,
    ) {}

    async list(userId: string): Promise<PriceAlert[]> {
        const rows = await this.prisma.priceAlert.findMany({
            where: { userId },
            orderBy: [{ metalType: 'asc' }, { priceEur: 'asc' }],
        });
        return rows.map(toDto);
    }

    async create(userId: string, body: CreatePriceAlert): Promise<PriceAlert> {
        const count = await this.prisma.priceAlert.count({
            where: { userId },
        });
        if (count >= PRICE_ALERT_MAX_PER_PERSON) {
            throw new BadRequestException(
                `You can have up to ${PRICE_ALERT_MAX_PER_PERSON} price alerts. Remove one first.`,
            );
        }
        // The starting point to compare the next stored price with.
        const latest = await this.prisma.metalSpotPrice.findFirst({
            where: { metalType: body.metalType, priceEur: { gt: 0 } },
            orderBy: { timestamp: 'desc' },
            select: { priceEur: true, timestamp: true },
        });
        const row = await this.prisma.priceAlert.create({
            data: {
                userId,
                ...body,
                lastPriceEur: latest?.priceEur ?? null,
                lastSeenAt: latest?.timestamp ?? null,
            },
        });
        return toDto(row);
    }

    async remove(userId: string, id: number): Promise<void> {
        const { count } = await this.prisma.priceAlert.deleteMany({
            where: { id, userId },
        });
        if (count === 0) throw new NotFoundException('Price alert not found');
    }

    /** Called once new prices are stored. Never throws: an alert must not fail a price refresh. */
    async check(stored: StoredSpot[]): Promise<void> {
        for (const price of stored) {
            let alerts: AlertWithUser[];
            try {
                alerts = await this.prisma.priceAlert.findMany({
                    where: { metalType: price.metalType },
                    include: {
                        user: {
                            select: {
                                id: true,
                                role: true,
                                admin: true,
                                isActive: true,
                                branch: { select: { region: true } },
                            },
                        },
                    },
                });
            } catch (error) {
                this.warn(`${price.metalType} price alerts`, error);
                continue;
            }
            for (const alert of alerts) {
                // One alert that fails must not stop the others.
                try {
                    await this.compare(alert, price);
                } catch (error) {
                    this.warn(`Price alert ${alert.id}`, error);
                }
            }
        }
    }

    /**
     * Moves an alert's baseline to the new price, and tells its owner when that step crossed their level.
     * Anything that fails leaves the old baseline, so the next stored price sees the crossing again.
     */
    private async compare(
        alert: AlertWithUser,
        price: StoredSpot,
    ): Promise<void> {
        if (alert.lastSeenAt && alert.lastSeenAt >= price.timestamp) return;

        const threshold = Number(alert.priceEur);
        const direction = alert.direction as PriceAlertDirection;
        // Looked up before the claim: a failed lookup throws with the crossing still to be seen.
        const tell =
            alert.lastPriceEur !== null &&
            crossed(
                direction,
                threshold,
                Number(alert.lastPriceEur),
                price.priceEur,
            ) &&
            !(
                alert.lastNotifiedAt &&
                price.timestamp.getTime() - alert.lastNotifiedAt.getTime() <
                    REPEAT_GAP_MS
            ) &&
            (await this.mayRead(alert.user));

        // Claimed on the value read, so two stores at the same moment raise one notification.
        const { count } = await this.prisma.priceAlert.updateMany({
            where: { id: alert.id, lastSeenAt: alert.lastSeenAt },
            data: {
                lastPriceEur: price.priceEur,
                lastSeenAt: price.timestamp,
                ...(tell ? { lastNotifiedAt: price.timestamp } : {}),
            },
        });
        if (count === 0 || !tell) return;

        const name = metalName(alert.metalType);
        const result = await this.notifications.notifyUser(alert.userId, {
            kind: 'price_alert',
            title: `${name} is at or ${direction} ${euro.format(threshold)}`,
            body: `${name} spot is now ${euro.format(price.priceEur)} an ounce.`,
            link: '/analytics',
        });
        if (result !== 'failed') return;
        // Give the claim back.
        await this.prisma.priceAlert.updateMany({
            where: { id: alert.id, lastSeenAt: price.timestamp },
            data: {
                lastPriceEur: alert.lastPriceEur,
                lastSeenAt: alert.lastSeenAt,
                lastNotifiedAt: alert.lastNotifiedAt,
            },
        });
    }

    /** What the controller asks for, checked again because access may have gone since the alert was set. */
    private async mayRead(user: AlertWithUser['user']): Promise<boolean> {
        const branch = capabilitiesFor({
            branchRegion: user.branch?.region ?? null,
            admin: user.admin,
        });
        if (!user.isActive || !branch.pricingWorkbook) return false;
        const held = await this.permissions.forUser(user);
        return (
            held.includes('page.analytics') && held.includes('analytics.market')
        );
    }

    private warn(what: string, error: unknown): void {
        this.logger.warn(
            `${what} not checked: ${error instanceof Error ? error.message : String(error)}`,
        );
    }
}

type AlertRow = Awaited<
    ReturnType<PrismaService['priceAlert']['findMany']>
>[number];
type AlertWithUser = AlertRow & {
    user: {
        id: string;
        role: Parameters<PermissionsService['forUser']>[0]['role'];
        admin: boolean;
        isActive: boolean;
        branch: { region: CapabilitySubject['branchRegion'] } | null;
    };
};

function toDto(row: AlertRow): PriceAlert {
    return {
        id: row.id,
        metalType: row.metalType,
        direction: row.direction as PriceAlertDirection,
        priceEur: Number(row.priceEur),
        createdAt: row.createdAt.toISOString(),
        lastNotifiedAt: row.lastNotifiedAt?.toISOString() ?? null,
    };
}
