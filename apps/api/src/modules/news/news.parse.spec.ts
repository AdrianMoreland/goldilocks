import type { NewsFeed } from './news.feeds';
import { mergeNews, parseFeed } from './news.parse';

const ALL: NewsFeed = { source: 'S', url: 'https://x.test/rss', keep: 'all' };
const RELEVANT: NewsFeed = { ...ALL, keep: 'relevant' };

const rss = (...items: string[]) =>
    `<?xml version="1.0"?><rss version="2.0"><channel><title>Channel</title>${items
        .map((i) => `<item>${i}</item>`)
        .join('')}</channel></rss>`;

const item = (title: string, link: string, extra = '') =>
    `<title>${title}</title><link>${link}</link>${extra}`;

describe('parseFeed', () => {
    it('reads title, link, date and excerpt as plain text', () => {
        const [only] = parseFeed(
            rss(
                item(
                    '<![CDATA[Gold&#8217;s record &amp; silver]]>',
                    'https://x.test/a',
                    '<pubDate>Wed, 23 Dec 2026 14:00:00 Z</pubDate><description>&lt;p&gt;Mine &lt;a href="javascript:1"&gt;supply&lt;/a&gt; fell&lt;script&gt;&lt;/script&gt;&lt;/p&gt;</description>',
                ),
            ),
            ALL,
        );
        expect(only).toEqual({
            title: 'Gold’s record & silver',
            url: 'https://x.test/a',
            source: 'S',
            publishedAt: '2026-12-23T14:00:00.000Z',
            excerpt: 'Mine supply fell',
            metals: ['GOLD', 'SILVER'],
            themes: ['supply-demand'],
        });
    });

    it('reads a date without a zone as UTC', () => {
        const [only] = parseFeed(
            rss(
                item(
                    'Gold',
                    'https://x.test/a',
                    '<pubDate>2026-12-24 20:06:18</pubDate>',
                ),
            ),
            ALL,
        );
        expect(only.publishedAt).toBe('2026-12-24T20:06:18.000Z');
    });

    it('drops items with no title or a link that is not http(s)', () => {
        const xml = rss(
            item('Gold', 'javascript:alert(1)'),
            item('Gold', 'data:text/html,x'),
            item('Gold', 'not a link'),
            item('', 'https://x.test/a'),
        );
        expect(parseFeed(xml, ALL)).toEqual([]);
    });

    it('shortens a long excerpt at a word', () => {
        const [only] = parseFeed(
            rss(
                item(
                    'Gold',
                    'https://x.test/a',
                    `<description>${'word '.repeat(100)}</description>`,
                ),
            ),
            ALL,
        );
        expect(only.excerpt.length).toBeLessThanOrEqual(221);
        expect(only.excerpt.endsWith('word…')).toBe(true);
    });

    it('keeps only metal or rate news from a general feed', () => {
        const xml = rss(
            item('Tobacco firm leaves market', 'https://x.test/1'),
            item('Goldman beats forecast', 'https://x.test/2'),
            item('Silver Lake buys a stake', 'https://x.test/5'),
            item('Platinum deficit widens', 'https://x.test/3'),
            item('ECB holds interest rates', 'https://x.test/4'),
        );
        expect(parseFeed(xml, RELEVANT).map((i) => i.url)).toEqual([
            'https://x.test/3',
            'https://x.test/4',
        ]);
    });

    it('returns nothing for a document that is not a feed', () => {
        expect(parseFeed('<html>Access Denied</html>', ALL)).toEqual([]);
    });
});

describe('mergeNews', () => {
    it('lists newest first and drops repeats by link or headline', () => {
        const xml = rss(
            item(
                'Gold up',
                'https://x.test/a?utm=1',
                '<pubDate>Mon, 21 Dec 2026 10:00:00 GMT</pubDate>',
            ),
            item(
                'Gold up again',
                'https://x.test/a',
                '<pubDate>Tue, 22 Dec 2026 10:00:00 GMT</pubDate>',
            ),
            item(
                'GOLD UP, AGAIN!',
                'https://x.test/b',
                '<pubDate>Sun, 20 Dec 2026 10:00:00 GMT</pubDate>',
            ),
            item(
                'Silver up',
                'https://x.test/c',
                '<pubDate>Wed, 23 Dec 2026 10:00:00 GMT</pubDate>',
            ),
        );
        expect(mergeNews(parseFeed(xml, ALL)).map((i) => i.title)).toEqual([
            'Silver up',
            'Gold up again',
        ]);
    });
});
