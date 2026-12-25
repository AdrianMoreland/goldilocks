import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron } from '@nestjs/schedule';
import {
    ACTIVITY_AREA_LABELS,
    type ActivityArea,
    type ActivityBatch,
    type ActivityFeedItem,
    type ActivityOverview,
    type ActivityPerson,
    type ActivityPersonDetail,
    type AnalyticsKpi,
    type AnalyticsPeriod,
    type AnalyticsPreset,
    activityActionLabel,
    resolveAnalyticsPeriod,
} from '@goldilocks/shared-types';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { RedisService } from '../../infrastructure/redis/redis.service';
import { dublinToday } from '../analytics/analytics.service';
import { fillHeat } from '../analytics/analytics.shape';
import {
    MINUTE_MS,
    DAY_MS,
    MINUTE_SECONDS,
} from '../../common/utils/durations';
import { dayWindowStart } from '../../common/utils/date.utils';

const TZ = 'Europe/Dublin';
/** Raw activity is kept 13 months (about 396 days), then deleted nightly. */
export const ACTIVITY_RETENTION_DAYS = 396;
/** Browser clocks drift: an event dated more than this far back (or in the future) is stamped "now". */
const MAX_EVENT_AGE_MS = 15 * MINUTE_MS;
/** A gap longer than this between two events starts a new session. */
const SESSION_GAP = '30 minutes';
const CACHE_TTL_SECONDS = MINUTE_SECONDS;
const FEED_LIMIT = 100;

export interface ActivityViewer {
    id: string;
    email: string;
}

interface Who {
    id: string;
    firstName: string;
    lastName: string;
    role: string;
    email: string;
    branch: { name: string } | null;
}

type Row = Record<string, unknown>;
const n = (v: unknown) => (v === null || v === undefined ? 0 : Number(v));
const iso = (d: unknown) => (d instanceof Date ? d.toISOString() : String(d));
const day = (d: unknown) =>
    d instanceof Date ? d.toISOString().slice(0, 10) : String(d).slice(0, 10);

function daysBetween(from: string, to: string): string[] {
    const out: string[] = [];
    for (
        let t = Date.parse(`${from}T00:00:00Z`);
        t <= Date.parse(`${to}T00:00:00Z`);
        t += DAY_MS
    ) {
        out.push(new Date(t).toISOString().slice(0, 10));
    }
    return out;
}
const shiftDay = (d: string, by: number) =>
    new Date(Date.parse(`${d}T00:00:00Z`) + by * DAY_MS)
        .toISOString()
        .slice(0, 10);

function kpi(
    key: string,
    label: string,
    unit: AnalyticsKpi['unit'],
    value: number | null,
    previous: number | null,
    hint?: string,
): AnalyticsKpi {
    return { key, label, unit, value, previous, ...(hint ? { hint } : {}) };
}

const areaLabel = (a: string) => ACTIVITY_AREA_LABELS[a as ActivityArea] ?? a;

/**
 * Staff activity: records page views, actions and active time, and builds the Admin Console's Activity tab.
 * Emails in ACTIVITY_PRIVATE_EMAILS are still recorded but shown only to that person themselves.
 */
@Injectable()
export class ActivityService {
    private readonly logger = new Logger(ActivityService.name);

    constructor(
        private readonly prisma: PrismaService,
        private readonly redis: RedisService,
        private readonly config: ConfigService,
    ) {}

    /** A batch from the app: views and client-side actions, plus active seconds for the current hour. */
    async record(
        userId: string,
        batch: ActivityBatch,
        now = new Date(),
    ): Promise<{ saved: number }> {
        const stamp = (at?: string) => {
            const t = at ? Date.parse(at) : NaN;
            return Number.isFinite(t) &&
                t <= now.getTime() &&
                now.getTime() - t <= MAX_EVENT_AGE_MS
                ? new Date(t)
                : now;
        };
        if (batch.events.length) {
            await this.prisma.userActivity.createMany({
                data: batch.events.map((e) => ({
                    userId,
                    at: stamp(e.at),
                    kind: e.kind,
                    area: e.area,
                    action: e.kind === 'action' ? (e.action ?? null) : null,
                    detail: e.detail || null,
                })),
            });
        }
        if (batch.activeSeconds > 0) {
            const hour = new Date(now);
            hour.setUTCMinutes(0, 0, 0);
            // Never more than a full hour in one bucket, however many tabs report.
            await this.prisma.$executeRaw`
                INSERT INTO user_active_hours ("userId", hour, seconds) VALUES (${userId}, ${hour}, ${Math.min(batch.activeSeconds, 3600)})
                ON CONFLICT ("userId", hour) DO UPDATE SET seconds = LEAST(3600, user_active_hours.seconds + EXCLUDED.seconds)`;
        }
        return { saved: batch.events.length };
    }

    /** A server-side action (from the activity interceptor). Never throws: tracking must not fail a request. */
    recordAction(
        userId: string,
        area: ActivityArea,
        action: string,
        detail?: string,
    ): void {
        this.prisma.userActivity
            .create({
                data: {
                    userId,
                    kind: 'action',
                    area,
                    action,
                    detail: detail ?? null,
                },
            })
            .catch((error: unknown) =>
                this.logger.warn(
                    `Could not record ${action}: ${error instanceof Error ? error.message : String(error)}`,
                ),
            );
    }

    @Cron('45 4 * * *')
    async purge(now = new Date()): Promise<void> {
        try {
            const cutoff = dayWindowStart(ACTIVITY_RETENTION_DAYS, now);
            const [events, hours] = await Promise.all([
                this.prisma.userActivity.deleteMany({
                    where: { at: { lt: cutoff } },
                }),
                this.prisma.userActiveHour.deleteMany({
                    where: { hour: { lt: cutoff } },
                }),
            ]);
            if (events.count || hours.count)
                this.logger.log(
                    `Purged ${events.count} activity row(s) and ${hours.count} active-hour row(s) older than 13 months.`,
                );
        } catch (error) {
            this.logger.warn(
                `Purge failed: ${error instanceof Error ? error.message : String(error)}`,
            );
        }
    }

    private privateEmails(): string[] {
        return (this.config.get<string>('ACTIVITY_PRIVATE_EMAILS') ?? '')
            .split(',')
            .map((e) => e.trim().toLowerCase())
            .filter(Boolean);
    }

    /** People the viewer may see: active accounts, minus private ones other than the viewer. */
    private async visiblePeople(
        viewer: ActivityViewer,
    ): Promise<{ people: Who[]; hiddenKey: string }> {
        const hidden = this.privateEmails().filter(
            (e) => e !== viewer.email.toLowerCase(),
        );
        const people = await this.prisma.user.findMany({
            where: { isActive: true },
            select: {
                id: true,
                firstName: true,
                lastName: true,
                role: true,
                email: true,
                branch: { select: { name: true } },
            },
            orderBy: { firstName: 'asc' },
        });
        const visible = people.filter(
            (p) => !hidden.includes(p.email.toLowerCase()),
        );
        return {
            people: visible,
            hiddenKey:
                hidden.length === this.privateEmails().length
                    ? 'public'
                    : `self-${viewer.id}`,
        };
    }

    async overview(
        preset: AnalyticsPreset,
        viewer: ActivityViewer,
    ): Promise<ActivityOverview> {
        const { people, hiddenKey } = await this.visiblePeople(viewer);
        const today = dublinToday();
        const key = `activity:overview:${preset}:${today}:${hiddenKey}`;
        const hit = await this.redis.get<ActivityOverview>(key);
        if (hit) return hit;
        const result = await this.buildOverview(
            resolveAnalyticsPeriod(preset, today),
            today,
            people,
        );
        await this.redis.set(key, result, CACHE_TTL_SECONDS);
        return result;
    }

    async person(
        id: string,
        preset: AnalyticsPreset,
        viewer: ActivityViewer,
    ): Promise<ActivityPersonDetail> {
        const { people } = await this.visiblePeople(viewer);
        const who = people.find((p) => p.id === id);
        if (!who) throw new NotFoundException('Person not found');
        const today = dublinToday();
        return this.buildPerson(
            resolveAnalyticsPeriod(preset, today),
            today,
            who,
        );
    }

    /** Per person: active minutes per day, events, sessions and assistant questions in one range. */
    private async totals(ids: string[], from: string, to: string) {
        const [minutes, events, sessions, ai, lastSeen] = await Promise.all([
            this.prisma.$queryRaw<Row[]>`
                SELECT "userId" AS id, (hour AT TIME ZONE ${TZ})::date AS day, sum(seconds)::int AS seconds
                FROM user_active_hours
                WHERE "userId" = ANY(${ids}) AND (hour AT TIME ZONE ${TZ})::date BETWEEN ${from}::date AND ${to}::date
                GROUP BY 1, 2`,
            this.prisma.$queryRaw<Row[]>`
                SELECT "userId" AS id, kind, area, action, (at AT TIME ZONE ${TZ})::date AS day, count(*)::int AS n
                FROM user_activity
                WHERE "userId" = ANY(${ids}) AND (at AT TIME ZONE ${TZ})::date BETWEEN ${from}::date AND ${to}::date
                GROUP BY 1, 2, 3, 4, 5`,
            this.prisma.$queryRaw<Row[]>`
                SELECT id, day, count(*)::int AS n FROM (
                    SELECT "userId" AS id, at, (at AT TIME ZONE ${TZ})::date AS day,
                           lag(at) OVER (PARTITION BY "userId" ORDER BY at) AS prev
                    FROM user_activity
                    WHERE "userId" = ANY(${ids}) AND (at AT TIME ZONE ${TZ})::date BETWEEN ${from}::date AND ${to}::date
                ) t
                WHERE prev IS NULL OR at - prev > ${SESSION_GAP}::interval
                GROUP BY 1, 2`,
            this.prisma.$queryRaw<Row[]>`
                SELECT "userId" AS id, ("createdAt" AT TIME ZONE ${TZ})::date AS day, count(*)::int AS n
                FROM ai_question_logs
                WHERE "userId" = ANY(${ids}) AND ("createdAt" AT TIME ZONE ${TZ})::date BETWEEN ${from}::date AND ${to}::date
                GROUP BY 1, 2`,
            this.prisma.$queryRaw<Row[]>`
                SELECT id, max(at) AS at FROM (
                    SELECT "userId" AS id, max(at) AS at FROM user_activity WHERE "userId" = ANY(${ids}) GROUP BY 1
                    UNION ALL
                    SELECT "userId", max(hour) FROM user_active_hours WHERE "userId" = ANY(${ids}) GROUP BY 1
                ) t GROUP BY 1`,
        ]);
        return { minutes, events, sessions, ai, lastSeen };
    }

    private personRows(
        people: Who[],
        t: Awaited<ReturnType<ActivityService['totals']>>,
        trendDays: string[],
        trendMinutes: Row[],
    ): ActivityPerson[] {
        return people.map((p) => {
            const mine = <T extends Row>(rows: T[]) =>
                rows.filter((r) => r.id === p.id);
            const days = new Set<string>();
            mine(t.minutes).forEach(
                (r) => n(r.seconds) >= 30 && days.add(day(r.day)),
            );
            mine(t.events).forEach((r) => days.add(day(r.day)));
            mine(t.ai).forEach((r) => days.add(day(r.day)));
            const views = mine(t.events).filter((r) => r.kind === 'view');
            const byArea = new Map<string, number>();
            views.forEach((r) =>
                byArea.set(
                    String(r.area),
                    (byArea.get(String(r.area)) ?? 0) + n(r.n),
                ),
            );
            const top = [...byArea.entries()].sort((a, b) => b[1] - a[1])[0];
            const seen = mine(t.lastSeen)[0]?.at;
            const trendBy = new Map(
                mine(trendMinutes).map((r) => [day(r.day), n(r.seconds)]),
            );
            const aiCount = mine(t.ai).reduce((a, r) => a + n(r.n), 0);
            return {
                id: p.id,
                name: `${p.firstName} ${p.lastName}`.trim(),
                role: p.role,
                branch: p.branch?.name ?? null,
                lastSeen: seen ? iso(seen) : null,
                daysActive: days.size,
                sessions: mine(t.sessions).reduce((a, r) => a + n(r.n), 0),
                activeMinutes: Math.round(
                    mine(t.minutes).reduce((a, r) => a + n(r.seconds), 0) / 60,
                ),
                pageViews: views.reduce((a, r) => a + n(r.n), 0),
                actions:
                    mine(t.events)
                        .filter((r) => r.kind === 'action')
                        .reduce((a, r) => a + n(r.n), 0) + aiCount,
                aiQuestions: aiCount,
                topArea: top ? areaLabel(top[0]) : null,
                trend: trendDays.map((d) =>
                    Math.round((trendBy.get(d) ?? 0) / 60),
                ),
            };
        });
    }

    private async feed(
        ids: string[],
        names: Map<string, string>,
        from: string,
        to: string,
        limit = FEED_LIMIT,
    ): Promise<ActivityFeedItem[]> {
        const rows = await this.prisma.$queryRaw<Row[]>`
            SELECT * FROM (
                SELECT at, "userId" AS id, area, action, detail FROM user_activity
                WHERE kind = 'action' AND "userId" = ANY(${ids}) AND (at AT TIME ZONE ${TZ})::date BETWEEN ${from}::date AND ${to}::date
                UNION ALL
                SELECT "createdAt", "userId", 'assistant', 'assistant.ask', mode FROM ai_question_logs
                WHERE "userId" = ANY(${ids}) AND ("createdAt" AT TIME ZONE ${TZ})::date BETWEEN ${from}::date AND ${to}::date
            ) t ORDER BY at DESC LIMIT ${limit}`;
        const MODES: Record<string, string> = {
            procedures: 'Procedures',
            email: 'Email draft',
            whatsapp: 'WhatsApp draft',
        };
        return rows.map((r) => ({
            at: iso(r.at),
            personId: String(r.id),
            name: names.get(String(r.id)) ?? 'Unknown',
            area: areaLabel(String(r.area)),
            action: activityActionLabel(String(r.action)),
            detail:
                r.action === 'assistant.ask'
                    ? (MODES[String(r.detail)] ?? null)
                    : typeof r.detail === 'string'
                      ? r.detail
                      : null,
        }));
    }

    private async heat(ids: string[], from: string, to: string) {
        const rows = await this.prisma.$queryRaw<
            { dow: number; hour: number; n: number }[]
        >`
            SELECT extract(dow FROM at AT TIME ZONE ${TZ})::int AS dow, extract(hour FROM at AT TIME ZONE ${TZ})::int AS hour, count(*)::int AS n
            FROM user_activity
            WHERE "userId" = ANY(${ids}) AND (at AT TIME ZONE ${TZ})::date BETWEEN ${from}::date AND ${to}::date
            GROUP BY 1, 2`;
        return fillHeat(rows);
    }

    private ranked(events: Row[], ai: Row[]) {
        const areas = new Map<string, number>();
        const actions = new Map<string, number>();
        for (const r of events) {
            if (r.kind === 'view')
                areas.set(
                    areaLabel(String(r.area)),
                    (areas.get(areaLabel(String(r.area))) ?? 0) + n(r.n),
                );
            else
                actions.set(
                    activityActionLabel(String(r.action)),
                    (actions.get(activityActionLabel(String(r.action))) ?? 0) +
                        n(r.n),
                );
        }
        const asked = ai.reduce((a, r) => a + n(r.n), 0);
        if (asked)
            actions.set(
                activityActionLabel('assistant.ask'),
                (actions.get(activityActionLabel('assistant.ask')) ?? 0) +
                    asked,
            );
        const sort = (m: Map<string, number>) =>
            [...m.entries()]
                .map(([label, value]) => ({ label, value }))
                .sort((a, b) => b.value - a.value);
        return { areas: sort(areas), actions: sort(actions) };
    }

    private async buildOverview(
        period: AnalyticsPeriod,
        today: string,
        people: Who[],
    ): Promise<ActivityOverview> {
        const ids = people.map((p) => p.id);
        const { current, previous } = period;
        const trendDays = daysBetween(shiftDay(today, -13), today);
        const [cur, prev, trend, hours, feed] = await Promise.all([
            this.totals(ids, current.from, current.to),
            this.totals(ids, previous.from, previous.to),
            this.prisma.$queryRaw<Row[]>`
                SELECT "userId" AS id, (hour AT TIME ZONE ${TZ})::date AS day, sum(seconds)::int AS seconds FROM user_active_hours
                WHERE "userId" = ANY(${ids}) AND (hour AT TIME ZONE ${TZ})::date BETWEEN ${trendDays[0]}::date AND ${today}::date GROUP BY 1, 2`,
            this.heat(ids, current.from, current.to),
            this.feed(
                ids,
                new Map(
                    people.map((p) => [
                        p.id,
                        `${p.firstName} ${p.lastName}`.trim(),
                    ]),
                ),
                current.from,
                current.to,
            ),
        ]);
        const rows = this.personRows(people, cur, trendDays, trend).sort(
            (a, b) =>
                b.activeMinutes - a.activeMinutes || b.actions - a.actions,
        );
        const prevRows = this.personRows(people, prev, [], []);
        const sum = (
            list: ActivityPerson[],
            f: (p: ActivityPerson) => number,
        ) => list.reduce((a, p) => a + f(p), 0);
        const active = (list: ActivityPerson[]) =>
            list.filter((p) => p.daysActive > 0).length;

        const range = daysBetween(current.from, current.to);
        const perDay = <T>(rows: Row[], f: (r: Row[]) => T) => {
            const m = new Map<string, Row[]>();
            rows.forEach((r) =>
                m.set(day(r.day), [...(m.get(day(r.day)) ?? []), r]),
            );
            return (d: string) => f(m.get(d) ?? []);
        };
        const peopleOn = (d: string) =>
            new Set(
                [
                    ...cur.minutes.filter(
                        (r) => day(r.day) === d && n(r.seconds) >= 30,
                    ),
                    ...cur.events.filter((r) => day(r.day) === d),
                    ...cur.ai.filter((r) => day(r.day) === d),
                ].map((r) => String(r.id)),
            ).size;
        const sessionsOn = perDay(cur.sessions, (r) =>
            r.reduce((a, x) => a + n(x.n), 0),
        );
        const aiOn = perDay(cur.ai, (r) => r.reduce((a, x) => a + n(x.n), 0));
        const top = rows.filter((p) => p.activeMinutes > 0).slice(0, 5);
        const minutesOf = perDay(cur.minutes, (r) => r);
        const weekAgo = dayWindowStart(7).getTime();

        return {
            period,
            kpis: [
                kpi(
                    'people',
                    'People active',
                    'count',
                    active(rows),
                    active(prevRows),
                    `${rows.filter((p) => p.lastSeen && Date.parse(p.lastSeen) >= weekAgo).length} of ${people.length} this week`,
                ),
                kpi(
                    'hours',
                    'Time in the app',
                    'hours',
                    sum(rows, (p) => p.activeMinutes) / 60,
                    sum(prevRows, (p) => p.activeMinutes) / 60,
                ),
                kpi(
                    'actions',
                    'Actions',
                    'count',
                    sum(rows, (p) => p.actions),
                    sum(prevRows, (p) => p.actions),
                ),
                kpi(
                    'ai',
                    'Assistant questions',
                    'count',
                    sum(rows, (p) => p.aiQuestions),
                    sum(prevRows, (p) => p.aiQuestions),
                ),
            ],
            byDay: range.map((d) => ({
                day: d,
                people: peopleOn(d),
                sessions: sessionsOn(d),
                ai: aiOn(d),
            })),
            minutesByPerson: range.map((d) => {
                const rowsOn = minutesOf(d);
                const row: Record<string, number | string> = { day: d };
                top.forEach(
                    (p, i) =>
                        (row[`p${i}`] = Math.round(
                            rowsOn
                                .filter((r) => r.id === p.id)
                                .reduce((a, r) => a + n(r.seconds), 0) / 60,
                        )),
                );
                row.others = Math.round(
                    rowsOn
                        .filter((r) => !top.some((p) => p.id === r.id))
                        .reduce((a, r) => a + n(r.seconds), 0) / 60,
                );
                return row;
            }),
            personKeys: [
                ...top.map((p, i) => ({
                    key: `p${i}`,
                    label: p.name.split(' ')[0] ?? p.name,
                })),
                { key: 'others', label: 'Others' },
            ],
            hours,
            ...this.ranked(cur.events, cur.ai),
            people: rows,
            feed,
        };
    }

    private async buildPerson(
        period: AnalyticsPeriod,
        today: string,
        who: Who,
    ): Promise<ActivityPersonDetail> {
        const ids = [who.id];
        const { current, previous } = period;
        const yearFrom = shiftDay(today, -364);
        const trendDays = daysBetween(shiftDay(today, -13), today);
        const [cur, prev, year, hours, feed] = await Promise.all([
            this.totals(ids, current.from, current.to),
            this.totals(ids, previous.from, previous.to),
            this.prisma.$queryRaw<Row[]>`
                SELECT "userId" AS id, (hour AT TIME ZONE ${TZ})::date AS day, sum(seconds)::int AS seconds FROM user_active_hours
                WHERE "userId" = ${who.id} AND (hour AT TIME ZONE ${TZ})::date BETWEEN ${yearFrom}::date AND ${today}::date GROUP BY 1, 2`,
            this.heat(ids, current.from, current.to),
            this.feed(
                ids,
                new Map([[who.id, `${who.firstName} ${who.lastName}`.trim()]]),
                current.from,
                current.to,
                50,
            ),
        ]);
        const [person] = this.personRows([who], cur, trendDays, year);
        const [before] = this.personRows([who], prev, [], []);
        const yearBy = new Map(
            year.map((r) => [day(r.day), Math.round(n(r.seconds) / 60)]),
        );
        const perDay = (p: ActivityPerson) =>
            p.daysActive ? p.activeMinutes / p.daysActive / 60 : null;
        return {
            period,
            person,
            kpis: [
                kpi(
                    'days',
                    'Days active',
                    'count',
                    person.daysActive,
                    before.daysActive,
                    `of ${daysBetween(current.from, current.to).length} days`,
                ),
                kpi(
                    'perDay',
                    'Time per active day',
                    'hours',
                    perDay(person),
                    perDay(before),
                ),
                kpi(
                    'sessions',
                    'Sessions',
                    'count',
                    person.sessions,
                    before.sessions,
                ),
                kpi(
                    'ai',
                    'Assistant questions',
                    'count',
                    person.aiQuestions,
                    before.aiQuestions,
                ),
            ],
            year: daysBetween(yearFrom, today).map((d) => ({
                day: d,
                value: yearBy.get(d) ?? 0,
            })),
            hours,
            ...this.ranked(cur.events, cur.ai),
            feed,
        };
    }
}
