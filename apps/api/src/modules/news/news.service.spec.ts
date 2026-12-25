import { NEWS_FEEDS } from './news.feeds';
import { NewsService } from './news.service';

const feed = (title: string, link: string, date: Date) =>
    `<rss><channel><item><title>${title}</title><link>${link}</link><pubDate>${date.toUTCString()}</pubDate></item></channel></rss>`;

describe('NewsService', () => {
    const now = new Date();
    let fetchMock: jest.SpyInstance;
    const answer = (body: (url: string) => Response) =>
        fetchMock.mockImplementation((url) =>
            Promise.resolve(body(url as string)),
        );
    const goldOnly = (url: string) =>
        url === NEWS_FEEDS[0].url
            ? new Response(feed('Gold up', 'https://x.test/a', now))
            : new Response('nope', { status: 500 });

    beforeEach(() => {
        fetchMock = jest.spyOn(globalThis, 'fetch');
    });
    afterEach(() => fetchMock.mockRestore());

    it('reads only the fixed addresses, once for callers arriving together', async () => {
        answer(goldOnly);
        const service = new NewsService();
        await Promise.all([service.list(), service.list()]);
        await service.list();
        expect(fetchMock.mock.calls.map((c) => c[0] as string)).toEqual(
            NEWS_FEEDS.map((f) => f.url),
        );
    });

    it('names the sources that did not answer and keeps the rest', async () => {
        answer(goldOnly);
        const result = await new NewsService().list();
        expect(result.items.map((i) => i.title)).toEqual(['Gold up']);
        expect(result.unavailable).toContain('BBC News');
        expect(result.fetchedAt).not.toBeNull();
    });

    it('keeps the headlines it holds when a later read gets a block page', async () => {
        answer(goldOnly);
        const service = new NewsService();
        await service.list();
        answer(() => new Response('<html>Access Denied</html>'));
        await service.refresh();
        const result = await service.list();
        expect(result.items.map((i) => i.title)).toEqual(['Gold up']);
        expect(result.unavailable).toContain('The Guardian');
    });

    it('leaves out headlines older than thirty days', async () => {
        const old = new Date(now.getTime() - 31 * 24 * 60 * 60_000);
        answer(() => new Response(feed('Old gold', 'https://x.test/o', old)));
        expect((await new NewsService().list()).items).toEqual([]);
    });
});
