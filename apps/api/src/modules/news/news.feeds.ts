export interface NewsFeed {
    source: string;
    url: string;
    /** 'relevant' drops items that name no metal and no rate or inflation term: for general news feeds. */
    keep: 'all' | 'relevant';
}

/** The only addresses the server fetches. Fixed here on purpose: never one a user types. */
export const NEWS_FEEDS: readonly NewsFeed[] = [
    {
        source: 'The Guardian',
        url: 'https://www.theguardian.com/business/gold/rss',
        keep: 'all',
    },
    {
        source: 'The Guardian',
        url: 'https://www.theguardian.com/business/silver/rss',
        keep: 'all',
    },
    {
        source: 'The Guardian',
        url: 'https://www.theguardian.com/business/commodities/rss',
        keep: 'relevant',
    },
    {
        source: 'Silver Institute',
        url: 'https://silverinstitute.org/feed/',
        keep: 'all',
    },
    {
        source: 'Investing.com',
        url: 'https://www.investing.com/rss/news_11.rss',
        keep: 'relevant',
    },
    {
        source: 'BBC News',
        url: 'https://feeds.bbci.co.uk/news/business/rss.xml',
        keep: 'relevant',
    },
    {
        source: 'RTÉ News',
        url: 'https://www.rte.ie/feeds/rss/?index=/news/business/',
        keep: 'relevant',
    },
    {
        source: 'European Central Bank',
        url: 'https://www.ecb.europa.eu/rss/press.html',
        keep: 'relevant',
    },
    {
        source: 'Federal Reserve',
        url: 'https://www.federalreserve.gov/feeds/press_monetary.xml',
        keep: 'all',
    },
    {
        source: 'Bank of England',
        url: 'https://www.bankofengland.co.uk/rss/news',
        keep: 'relevant',
    },
];
