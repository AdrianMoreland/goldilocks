import type { NewsItem, NewsMetal, NewsTheme } from '@goldilocks/shared-types';
import type { NewsFeed } from './news.feeds';

const EXCERPT_LENGTH = 220;

const NAMED: Record<string, string> = {
    amp: '&',
    lt: '<',
    gt: '>',
    quot: '"',
    apos: "'",
    nbsp: ' ',
    ndash: '–',
    mdash: '—',
    lsquo: '‘',
    rsquo: '’',
    ldquo: '“',
    rdquo: '”',
    hellip: '…',
    pound: '£',
    euro: '€',
};

function decode(text: string): string {
    return text.replace(
        /&(#x[0-9a-f]+|#\d+|[a-z]+);/gi,
        (whole, name: string) => {
            if (name[0] !== '#') return NAMED[name.toLowerCase()] ?? whole;
            const code =
                name[1].toLowerCase() === 'x'
                    ? parseInt(name.slice(2), 16)
                    : Number(name.slice(1));
            return code <= 0x10ffff ? String.fromCodePoint(code) : whole;
        },
    );
}

/** The text between <name> and </name>, XML-unescaped. CDATA is already literal. */
function field(block: string, name: string): string {
    const open = new RegExp(`<${name}(?:\\s[^<>]*)?>`).exec(block);
    if (!open) return '';
    const start = open.index + open[0].length;
    const end = block.indexOf(`</${name}>`, start);
    if (end < 0) return '';
    const raw = block.slice(start, end).trim();
    return raw.startsWith('<![CDATA[')
        ? raw.slice(9, raw.lastIndexOf(']]>'))
        : decode(raw);
}

/** Markup removed: what is left is shown as plain text. */
function plain(value: string): string {
    return decode(value.replace(/<[^<>]*>/g, ' '))
        .replace(/\s+/g, ' ')
        .trim();
}

function excerptOf(text: string): string {
    if (text.length <= EXCERPT_LENGTH) return text;
    const cut = text.slice(0, EXCERPT_LENGTH);
    const space = cut.lastIndexOf(' ');
    return `${cut.slice(0, space > 0 ? space : EXCERPT_LENGTH)}…`;
}

function httpUrl(value: string): string | null {
    try {
        const url = new URL(value.trim());
        return url.protocol === 'http:' || url.protocol === 'https:'
            ? url.href
            : null;
    } catch {
        return null;
    }
}

function isoDate(value: string): string | null {
    const text = value.trim();
    // "2026-12-24 20:06:18" carries no zone; read it as UTC rather than the server's zone.
    const time = Date.parse(
        /^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/.test(text)
            ? `${text.replace(' ', 'T')}Z`
            : text,
    );
    return Number.isNaN(time) ? null : new Date(time).toISOString();
}

const METALS: [NewsMetal, RegExp][] = [
    ['GOLD', /\b(gold|bullion)\b/i],
    // Not the investment firm Silver Lake, or a "silver lining".
    ['SILVER', /\bsilver\b(?! (lake|lining))/i],
    ['PLATINUM', /\bplatinum\b/i],
    ['PALLADIUM', /\bpalladium\b/i],
];

const THEMES: [NewsTheme, RegExp][] = [
    [
        'central-banks',
        /\b(central banks?|ECB|Federal Reserve|the Fed|Fed's|FOMC|Bank of England|interest rates?|rate (cut|hike|rise)s?|monetary policy|bank rate)\b/i,
    ],
    ['inflation', /\b(inflation|CPI|consumer prices|cost of living)\b/i],
    [
        'currencies',
        /\b(currency|currencies|exchange rates?|the (euro|dollar|pound)|sterling|forex)\b/i,
    ],
    [
        'geopolitics',
        /\b(war|sanctions?|tariffs?|trade (war|truce|deal)|geopolitic\w*|conflict)\b/i,
    ],
    [
        'supply-demand',
        /\b(mining|miners?|mines?|refiner(y|ies)|supply|demand|ETFs?|output|production)\b/i,
    ],
];

/** What makes a general-news item worth showing: a metal, or one of these. */
const RELEVANT =
    /\b(interest rates?|rate (cut|hike|rise)s?|monetary policy|inflation|central banks?|FOMC|bank rate)\b/i;

const matching = <T>(rules: [T, RegExp][], text: string): T[] =>
    rules.filter(([, pattern]) => pattern.test(text)).map(([key]) => key);

/** The items of an RSS 2.0 document. Anything without a title and an http(s) link is dropped. */
export function parseFeed(xml: string, feed: NewsFeed): NewsItem[] {
    const items: NewsItem[] = [];
    // Split on the closing tag so a long or broken document is read once, not rescanned per item.
    for (const chunk of xml.split('</item>').slice(0, -1)) {
        const start = chunk.search(/<item[\s>]/);
        if (start < 0) continue;
        const block = chunk.slice(start);
        const title = plain(field(block, 'title'));
        const url = httpUrl(field(block, 'link'));
        if (!title || !url) continue;
        const description = plain(field(block, 'description'));
        const text = `${title} ${description}`;
        const metals = matching(METALS, text);
        if (
            feed.keep === 'relevant' &&
            metals.length === 0 &&
            !RELEVANT.test(text)
        ) {
            continue;
        }
        items.push({
            title,
            url,
            source: feed.source,
            publishedAt: isoDate(field(block, 'pubDate')),
            excerpt: description === title ? '' : excerptOf(description),
            metals,
            themes: matching(THEMES, text),
        });
    }
    return items;
}

const linkKey = (url: string) => url.replace(/[?#].*$/, '').replace(/\/+$/, '');
const titleKey = (title: string) =>
    title.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');

/** Newest first; a story is listed once, whether it repeats by link or by headline. */
export function mergeNews(items: NewsItem[]): NewsItem[] {
    const seen = new Set<string>();
    return [...items]
        .sort((a, b) =>
            (b.publishedAt ?? '').localeCompare(a.publishedAt ?? ''),
        )
        .filter((item) => {
            const keys = [linkKey(item.url), titleKey(item.title)];
            if (keys.some((key) => key && seen.has(key))) return false;
            keys.forEach((key) => seen.add(key));
            return true;
        });
}
