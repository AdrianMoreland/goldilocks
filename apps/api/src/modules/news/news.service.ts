import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import type { NewsItem, NewsList } from '@goldilocks/shared-types';
import { NEWS_FEEDS, type NewsFeed } from './news.feeds';
import { mergeNews, parseFeed } from './news.parse';

const FETCH_TIMEOUT_MS = 10_000;
const MAX_FEED_BYTES = 3_000_000;
const STALE_MS = 60 * 60_000;
const MAX_AGE_MS = 30 * 24 * 60 * 60_000;
const MAX_ITEMS = 200;

/**
 * Headlines kept in memory: nothing here is worth a table, and a restart simply reads the feeds again.
 * Read every 30 minutes, and on request if that has not happened for an hour.
 */
@Injectable()
export class NewsService {
    private readonly logger = new Logger(NewsService.name);
    private readonly bySource = new Map<string, NewsItem[]>();
    private unavailable: string[] = [];
    private fetchedAt: Date | null = null;
    private triedAt: Date | null = null;
    private running: Promise<void> | null = null;

    async list(now = new Date()): Promise<NewsList> {
        if (!this.triedAt) {
            await this.refresh();
        } else if (now.getTime() - this.triedAt.getTime() > STALE_MS) {
            void this.refresh();
        }
        const oldest = new Date(now.getTime() - MAX_AGE_MS).toISOString();
        const recent = [...this.bySource.values()]
            .flat()
            .filter((i) => !i.publishedAt || i.publishedAt >= oldest);
        return {
            items: mergeNews(recent).slice(0, MAX_ITEMS),
            fetchedAt: this.fetchedAt?.toISOString() ?? null,
            unavailable: this.unavailable,
        };
    }

    /** Callers arriving while a read is under way share it. */
    @Cron('*/30 * * * *')
    refresh(): Promise<void> {
        this.running ??= this.readAll().finally(() => {
            this.running = null;
        });
        return this.running;
    }

    private async readAll(): Promise<void> {
        const failed = new Set<string>();
        let answered = false;
        await Promise.all(
            NEWS_FEEDS.map(async (feed) => {
                try {
                    const items = parseFeed(await this.read(feed), feed);
                    this.bySource.set(feed.url, items);
                    answered = true;
                } catch (error) {
                    failed.add(feed.source);
                    this.logger.warn(
                        `News feed ${feed.url} failed: ${error instanceof Error ? error.message : String(error)}`,
                    );
                }
            }),
        );
        this.unavailable = [...failed].sort();
        this.triedAt = new Date();
        if (answered) this.fetchedAt = this.triedAt;
    }

    private async read(feed: NewsFeed): Promise<string> {
        const response = await fetch(feed.url, {
            signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
            headers: {
                // A browser-like agent is refused by some publishers.
                'User-Agent': 'NewsReader/1.0',
                Accept: 'application/rss+xml, application/xml, text/xml',
            },
        });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        if (!response.body) return '';
        const chunks: Uint8Array[] = [];
        let size = 0;
        // Node's stream is async iterable; the DOM typing of fetch does not say so.
        const body = response.body as unknown as AsyncIterable<Uint8Array>;
        for await (const chunk of body) {
            size += chunk.length;
            if (size > MAX_FEED_BYTES) throw new Error('feed too large');
            chunks.push(chunk);
        }
        const text = Buffer.concat(chunks).toString('utf8');
        // A block page answered with 200 must not wipe the headlines already held.
        if (!text.includes('<rss')) throw new Error('not an RSS document');
        return text;
    }
}
