// @vitest-environment jsdom
// Market News right-sidebar panel: sidebar ordering below Watchlist & Pine Editor, free API parsers,
// fallback handling, category tabs, search filter, and retry/refresh.
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

(globalThis as { CSS?: unknown }).CSS ??= { escape: (v: string) => v };
(globalThis as { ResizeObserver?: unknown }).ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
};

import { VelaWorkspace } from '../src/workspace/VelaWorkspace';
import { registerWatchlistPanel } from '../src/widget/watchlist';
import { registerPineEditorPanel } from '../src/widget/pine-editor-panel';
import {
    fetchDefaultNews,
    parseCryptoCompareNews,
    parseRssJsonNews,
    parseRssXmlNews,
    registerNewsPanel,
    type NewsItem,
} from '../src/widget/news';

beforeAll(() => {
    Element.prototype.animate ??= (() => ({ cancel() {}, finish() {}, addEventListener() {} })) as unknown as Element['animate'];
});

const disposers: Array<() => void> = [];
afterEach(() => {
    for (const off of disposers.splice(0)) off();
    vi.restoreAllMocks();
    document.body.replaceChildren();
    document.head.replaceChildren();
});

const flush = (): Promise<void> => new Promise((r) => setTimeout(r, 20));

describe('Market News parsers & free feed fallbacks', () => {
    it('normalizes CryptoCompare payloads and drops unsafe URLs', () => {
        const items = parseCryptoCompareNews({
            Data: [
                {
                    id: '101',
                    title: 'Bitcoin rallies above key resistance',
                    body: '<p>Spot demand accelerated across major venues.</p>',
                    url: 'https://example.com/btc-rally',
                    source_info: { name: 'CoinDesk' },
                    published_on: 1_700_000_000,
                },
                {
                    id: '102',
                    title: 'Bad link',
                    url: 'javascript:alert(1)',
                },
            ],
        });
        expect(items).toHaveLength(1);
        expect(items[0]).toMatchObject({
            id: '101',
            title: 'Bitcoin rallies above key resistance',
            summary: 'Spot demand accelerated across major venues.',
            source: 'CoinDesk',
            url: 'https://example.com/btc-rally',
            category: 'crypto',
            publishedAt: 1_700_000_000_000,
        });
    });

    it('parses Yahoo Finance RSS XML when JSON relay fails', async () => {
        const rssXml = `<?xml version="1.0" encoding="UTF-8"?>
        <rss version="2.0"><channel>
          <item>
            <title><![CDATA[NVDA & MSFT lead S&amp;P 500 gains]]></title>
            <link>https://finance.yahoo.com/news/nvda-msft-1.html</link>
            <description>Tech megacaps pushed Wall Street higher.</description>
            <pubDate>Wed, 26 Nov 2026 14:00:00 GMT</pubDate>
          </item>
        </channel></rss>`;

        const parsed = parseRssXmlNews(rssXml, 'stocks', 'Yahoo Finance');
        expect(parsed).toHaveLength(1);
        expect(parsed[0]!.title).toBe('NVDA & MSFT lead S&P 500 gains');
        expect(parsed[0]!.source).toBe('Yahoo Finance');

        const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
            const url = String(input);
            if (url.includes('rss2json.com') && url.includes('yahoo.com')) {
                return new Response('rate limited', { status: 429 });
            }
            if (url.includes('allorigins.win')) {
                return new Response(rssXml, { status: 200 });
            }
            return new Response('{}', { status: 500 });
        });
        vi.stubGlobal('fetch', fetchMock);

        const stocks = await fetchDefaultNews('stocks');
        expect(stocks).toHaveLength(1);
        expect(stocks[0]!.url).toBe('https://finance.yahoo.com/news/nvda-msft-1.html');
    });

    it('falls back cleanly to rss2json CNBC/CoinTelegraph payloads', () => {
        const cnbc = parseRssJsonNews(
            {
                status: 'ok',
                items: [
                    {
                        guid: 'cnbc-1',
                        title: 'Dow Jones climbs on Treasury yield pullback',
                        link: 'https://www.cnbc.com/markets/dow-climbs.html',
                        description: 'Equities rallied into the close.',
                        pubDate: '2026-11-26 15:30:00',
                    },
                ],
            },
            'stocks',
            'CNBC',
        );
        expect(cnbc).toHaveLength(1);
        expect(cnbc[0]!.source).toBe('CNBC');
        expect(cnbc[0]!.category).toBe('stocks');
    });
});

describe('Right sidebar News panel', () => {
    it('places news below watchlist and pineEditor and filters crypto vs US stocks live news', async () => {
        const now = Date.now();
        let refreshCalls = 0;
        const cryptoItems: NewsItem[] = [
            {
                id: 'c1',
                title: 'ETH staking inflows reach monthly high',
                summary: 'Validators added fresh stake this week.',
                source: 'CryptoCompare',
                url: 'https://example.com/eth',
                category: 'crypto',
                publishedAt: now - 120_000,
            },
        ];
        const stockItems: NewsItem[] = [
            {
                id: 's1',
                title: 'AAPL & NVDA boost Nasdaq futures ahead of open',
                summary: 'US megacaps rise in pre-market trading.',
                source: 'Yahoo Finance',
                url: 'https://finance.yahoo.com/news/aapl-nvda',
                category: 'stocks',
                publishedAt: now - 60_000,
            },
        ];

        disposers.push(
            registerWatchlistPanel(),
            registerPineEditorPanel(),
            registerNewsPanel({
                pollIntervalMs: 0,
                fetchFeed: async (category) => {
                    refreshCalls += 1;
                    return category === 'crypto' ? cryptoItems : stockItems;
                },
            }),
        );

        const host = document.createElement('div');
        document.body.append(host);
        const ws = new VelaWorkspace(host, { layout: '1', layoutMode: 'desktop', sidebar: true });
        disposers.push(() => ws.destroy());

        const root = host.querySelector<HTMLElement>('.vela-workspace')!;
        const topBtns = [...root.querySelectorAll<HTMLButtonElement>('.vela-sidebar [data-section="top"] .vela-sidebar-btn')];
        expect(topBtns.map((b) => b.dataset.id)).toEqual(['watchlist', 'pineEditor', 'news']);

        const newsBtn = topBtns[2]!;
        expect(newsBtn.querySelector('svg')?.getAttribute('width')).toBe('1em');

        newsBtn.click();
        await flush();

        const panel = root.querySelector<HTMLElement>('.vela-panel-news')!;
        expect(panel.hidden).toBe(false);
        expect(refreshCalls).toBe(2);

        const cards = () => [...panel.querySelectorAll<HTMLAnchorElement>('.vela-news-card')];
        expect(cards()).toHaveLength(2);
        // Sorted newest first: US Stocks article before Crypto article
        expect(cards()[0]!.textContent).toContain('Yahoo Finance');
        expect(cards()[0]!.target).toBe('_blank');
        expect(cards()[1]!.textContent).toContain('CryptoCompare');

        // Filter to Crypto tab
        panel.querySelector<HTMLButtonElement>('.vela-news-tab[data-tab="crypto"]')!.click();
        expect(cards()).toHaveLength(1);
        expect(cards()[0]!.dataset.category).toBe('crypto');

        // Filter to US Stocks tab
        panel.querySelector<HTMLButtonElement>('.vela-news-tab[data-tab="stocks"]')!.click();
        expect(cards()).toHaveLength(1);
        expect(cards()[0]!.dataset.category).toBe('stocks');

        // Back to All and filter by ticker search
        panel.querySelector<HTMLButtonElement>('.vela-news-tab[data-tab="all"]')!.click();
        const search = panel.querySelector<HTMLInputElement>('.vela-news-search')!;
        search.value = 'NVDA';
        search.dispatchEvent(new Event('input', { bubbles: true }));
        expect(cards()).toHaveLength(1);
        expect(cards()[0]!.textContent).toContain('AAPL & NVDA');

        // Verify author handle, hashtag topic, and link preview exist in feed style
        expect(cards()[0]!.querySelector('.vela-news-topic')!.textContent).toContain('#');
        expect(cards()[0]!.querySelector('.vela-news-handle')!.textContent).toBe('@yahoofinance');
        expect(cards()[0]!.querySelector('.vela-news-linkurl')!.textContent).toContain('finance.yahoo.com');

        // Clear search and test AI & semis topic tab filter
        search.value = '';
        search.dispatchEvent(new Event('input', { bubbles: true }));
        panel.querySelector<HTMLButtonElement>('.vela-news-tab[data-tab="ai"]')!.click();
        expect(cards()).toHaveLength(1);
        expect(cards()[0]!.textContent).toContain('NVDA');

        // Opening Watchlist closes News (dock exclusivity)
        topBtns[0]!.click();
        expect(panel.hidden).toBe(true);
    });

    it('stages incoming live poll items behind the new posts pill when scrolled down', async () => {
        const now = Date.now();
        let batch = 1;
        disposers.push(
            registerWatchlistPanel(),
            registerPineEditorPanel(),
            registerNewsPanel({
                pollIntervalMs: 35,
                fetchFeed: async (category) => {
                    if (category === 'stocks') return [];
                    if (batch === 1) {
                        return [
                            {
                                id: 'c-init',
                                title: 'BTC consolidates near high',
                                summary: 'Spot flows steady.',
                                source: 'CoinDesk',
                                url: 'https://www.coindesk.com/btc-high',
                                category: 'crypto',
                                publishedAt: now - 60_000,
                            },
                        ];
                    }
                    return [
                        {
                            id: 'c-live-new',
                            title: 'Fed signals steady liquidity conditions',
                            summary: 'Macro desks react quickly.',
                            source: 'CoinDesk',
                            url: 'https://www.coindesk.com/fed-macro',
                            category: 'crypto',
                            publishedAt: now,
                        },
                        {
                            id: 'c-init',
                            title: 'BTC consolidates near high',
                            summary: 'Spot flows steady.',
                            source: 'CoinDesk',
                            url: 'https://www.coindesk.com/btc-high',
                            category: 'crypto',
                            publishedAt: now - 60_000,
                        },
                    ];
                },
            }),
        );

        const host = document.createElement('div');
        document.body.append(host);
        const ws = new VelaWorkspace(host, { layout: '1', layoutMode: 'desktop', sidebar: true });
        disposers.push(() => ws.destroy());

        const root = host.querySelector<HTMLElement>('.vela-workspace')!;
        root.querySelector<HTMLButtonElement>('.vela-sidebar-btn[data-id="news"]')!.click();
        await flush();

        const panel = root.querySelector<HTMLElement>('.vela-panel-news')!;
        const list = panel.querySelector<HTMLElement>('.vela-news-list')!;
        list.scrollTop = 120;
        batch = 2;

        await new Promise((r) => setTimeout(r, 70));
        const pill = panel.querySelector<HTMLButtonElement>('.vela-news-newpill')!;
        expect(pill.hidden).toBe(false);
        expect(pill.textContent).toContain('1 new posts');

        pill.click();
        expect(pill.hidden).toBe(true);
        expect(panel.querySelectorAll('.vela-news-card')).toHaveLength(2);
    });

    it('shows retry state on error and recovers when retry is clicked', async () => {
        let shouldFail = true;
        disposers.push(
            registerNewsPanel({
                pollIntervalMs: 0,
                fetchFeed: async (category) => {
                    if (shouldFail) throw new Error('network down');
                    return [
                        {
                            id: `${category}-ok`,
                            title: category === 'crypto' ? 'SOL hits new throughput record' : 'S&P 500 closes at record high',
                            summary: 'Live feed recovered.',
                            source: category === 'crypto' ? 'CryptoCompare' : 'Yahoo Finance',
                            url: `https://example.com/${category}`,
                            category,
                            publishedAt: Date.now(),
                        },
                    ];
                },
            }),
        );

        const host = document.createElement('div');
        document.body.append(host);
        const ws = new VelaWorkspace(host, { layout: '1', layoutMode: 'desktop', sidebar: true });
        disposers.push(() => ws.destroy());

        const root = host.querySelector<HTMLElement>('.vela-workspace')!;
        root.querySelector<HTMLButtonElement>('.vela-sidebar-btn[data-id="news"]')!.click();
        await flush();

        const panel = root.querySelector<HTMLElement>('.vela-panel-news')!;
        const retry = panel.querySelector<HTMLButtonElement>('.vela-news-retry');
        expect(retry).not.toBeNull();

        shouldFail = false;
        retry!.click();
        await flush();

        expect(panel.querySelectorAll('.vela-news-card')).toHaveLength(2);
        expect(panel.querySelector('.vela-news-retry')).toBeNull();
    });
});
