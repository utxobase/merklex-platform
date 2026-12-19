// Market News — a contributed right-sidebar live feed panel streaming real-time Crypto,
// Equities, Macro, AI, and Earnings headlines from free public APIs with topic channels,
// author handles, sort modes, new-post staging pill, and instant ticker/headline filtering.
import { css } from '@luxalgo/vela-ui/css';
import { iconEl, iconMarkup, registerIcon, svg16 } from '@luxalgo/vela-ui/icons';
import { t } from '@luxalgo/vela-ui/t';
import { msg } from '../core/i18n/message';
import { textOf } from '../core/i18n/text';
import type { MessageArgs, MessageLike, Translator } from '../core/i18n/types';
import { injectChromeStyles } from '../ui/chromeStyles';
import { mountMedusaLoadingContent } from '../renderers/native/chrome/MedusaStartupOverlay';
import { registerSidePanel, type SidePanelDescriptor, type SidePanelHandle, type WidgetContext } from './contributions';

function registerNewsIcons(): void {
    if (!iconMarkup('news')) {
        registerIcon(
            'news',
            svg16('<rect x="2" y="2.5" width="9.5" height="11" rx="1.2"/><path d="M11.5 5.5H14v6.5a1.5 1.5 0 0 1-1.5 1.5h-1"/><path d="M4.5 5.5h4.5M4.5 8h4.5M4.5 10.5h3"/>'),
        );
    }
    if (!iconMarkup('refresh')) {
        registerIcon('refresh', svg16('<path d="M13.5 8a5.5 5.5 0 1 1-1.4-3.65"/><path d="M13.5 2.5v3h-3"/>'));
    }
    if (!iconMarkup('external-link')) {
        registerIcon('external-link', svg16('<path d="M9.5 2.5h4v4M13.5 2.5 7.5 8.5M12 9.2v3.3a1 1 0 0 1-1 1H3.5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h3.3"/>'));
    }
    if (!iconMarkup('news-verified')) {
        registerIcon(
            'news-verified',
            '<svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.35"><circle cx="8" cy="8" r="5.8"/><path d="M5.4 8.2 7.2 10l3.5-3.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
        );
    }
    if (!iconMarkup('news-arrow-up')) {
        registerIcon('news-arrow-up', svg16('<path d="M8 12.5v-9M4.5 6.8 8 3.2l3.5 3.6"/>'));
    }
    if (!iconMarkup('news-search')) {
        registerIcon('news-search', svg16('<circle cx="7" cy="7" r="4.3"/><path d="m10.4 10.4 3.1 3.1"/>'));
    }
}

registerNewsIcons();

const STYLE_ID = 'vela-widget-news';

const CSS_TEXT = css`@layer vela.chrome {

.vela-news {
    display: flex;
    flex-direction: column;
    height: 100%;
    background: ${t.bg};
    color: ${t.fg};
    font-family: ${t.font};
}
.vela-news-bar {
    display: flex;
    flex-direction: column;
    background: ${t.bg};
    border-bottom: 1px solid ${t.border};
}
.vela-news-toprow {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 8px 12px 6px;
}
.vela-news-livepill {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 3px 9px;
    border-radius: 999px;
    background: color-mix(in srgb, ${t.up} 12%, ${t.surface.sunken});
    border: 1px solid color-mix(in srgb, ${t.up} 28%, ${t.border});
    color: ${t.fg.bright};
    font-size: 10.5px;
    font-weight: 700;
    letter-spacing: 0.03em;
    flex: none;
}
.vela-news-livedot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: ${t.up};
    box-shadow: 0 0 8px ${t.up};
    animation: vela-news-pulse 2s ease-in-out infinite;
}
@keyframes vela-news-pulse {
    0%, 100% { opacity: 1; transform: scale(1); }
    50% { opacity: 0.45; transform: scale(0.82); }
}
.vela-news-meta-text {
    font-size: 11px;
    color: ${t.fg.muted};
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
}
.vela-news-spacer { flex: 1 1 auto; }
.vela-news-sort {
    all: unset;
    box-sizing: border-box;
    height: 24px;
    padding: 0 8px;
    border-radius: ${t.radius.md};
    font-size: 11.5px;
    font-weight: 600;
    color: ${t.fg};
    display: inline-flex;
    align-items: center;
    gap: 4px;
    cursor: pointer;
    transition: background ${t.dur.fast} ${t.ease}, color ${t.dur.fast} ${t.ease};
}
.vela-news-sort:hover { background: ${t.hover}; color: ${t.fg.bright}; }
.vela-news-refresh {
    all: unset;
    box-sizing: border-box;
    width: 26px;
    height: 26px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    border-radius: ${t.radius.md};
    color: ${t.fg.muted};
    cursor: pointer;
    flex: none;
    transition:
        background ${t.dur.fast} ${t.ease},
        color ${t.dur.fast} ${t.ease},
        transform ${t.dur.fast} ${t.ease};
}
.vela-news-refresh:hover:not(:disabled) { background: ${t.hover}; color: ${t.fg.bright}; }
.vela-news-refresh:active:not(:disabled) { transform: scale(0.92); }
.vela-news-refresh:disabled { opacity: 0.45; cursor: default; }
.vela-news-refresh .vela-icon, .vela-news-refresh svg { width: 14px; height: 14px; }
.vela-news-refresh[data-loading='1'] svg { animation: vela-news-spin 850ms linear infinite; }
@keyframes vela-news-spin {
    from { transform: rotate(0deg); }
    to { transform: rotate(360deg); }
}
.vela-news-search-wrap {
    position: relative;
    margin: 0 12px 6px;
    display: flex;
    align-items: center;
    gap: 7px;
    height: 28px;
    padding: 0 10px;
    border-radius: ${t.radius.md};
    background: ${t.surface.sunken};
    border: 1px solid ${t.border.soft};
    color: ${t.fg.muted};
    transition: border-color ${t.dur.fast} ${t.ease};
}
.vela-news-search-wrap:focus-within { border-color: ${t.accent}; color: ${t.fg}; }
.vela-news-search-wrap .vela-icon, .vela-news-search-wrap svg { width: 13px; height: 13px; flex: none; }
.vela-news-search {
    all: unset;
    box-sizing: border-box;
    flex: 1 1 auto;
    min-width: 0;
    font-size: 12px;
    color: ${t.fg.bright};
}
.vela-news-search::placeholder { color: ${t.fg.muted}; }
.vela-news-tabs-row {
    display: flex;
    align-items: center;
    gap: 4px;
    padding: 0 10px;
    overflow-x: auto;
    scrollbar-width: none;
}
.vela-news-tabs-row::-webkit-scrollbar { display: none; }
.vela-news-tab {
    all: unset;
    box-sizing: border-box;
    position: relative;
    height: 30px;
    padding: 0 9px;
    font-size: 12px;
    font-weight: 500;
    white-space: nowrap;
    cursor: pointer;
    color: ${t.fg.muted};
    display: inline-flex;
    align-items: center;
    flex: none;
    border-bottom: 2px solid transparent;
    transition: color ${t.dur.fast} ${t.ease}, border-color ${t.dur.fast} ${t.ease};
}
.vela-news-tab:hover { color: ${t.fg.bright}; }
.vela-news-tab[data-active='1'] {
    color: ${t.fg.bright};
    font-weight: 700;
    border-bottom-color: ${t.fg.bright};
}
.vela-news-stage {
    position: relative;
    flex: 1 1 auto;
    min-height: 0;
    display: flex;
    flex-direction: column;
}
.vela-news-newpill:where(:not([hidden])) {
    position: absolute;
    top: 10px;
    left: 50%;
    transform: translateX(-50%);
    z-index: 5;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    height: 30px;
    padding: 0 13px;
    border-radius: 999px;
    background: ${t.surface.elev};
    border: 1px solid ${t.border.strong};
    color: ${t.fg.bright};
    font-size: 11.5px;
    font-weight: 600;
    cursor: pointer;
    box-shadow: 0 6px 20px color-mix(in srgb, ${t.bg} 78%, transparent);
    transition: background ${t.dur.fast} ${t.ease}, transform ${t.dur.fast} ${t.ease};
}
.vela-news-newpill:hover { background: ${t.hover.strong}; }
.vela-news-newpill:active { transform: translateX(-50%) scale(0.96); }
.vela-news-newpill .vela-icon, .vela-news-newpill svg { width: 12px; height: 12px; color: ${t.accent}; }
.vela-news-list {
    flex: 1 1 auto;
    min-height: 0;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
}
.vela-news-card {
    position: relative;
    display: flex;
    flex-direction: column;
    gap: 7px;
    padding: 12px 14px;
    border-bottom: 1px solid ${t.border.soft};
    background: transparent;
    color: inherit;
    text-decoration: none;
    cursor: pointer;
    transition: background ${t.dur.fast} ${t.ease};
}
.vela-news-card:hover { background: ${t.hover}; }
.vela-news-topic-row {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 11px;
    color: ${t.fg.muted};
}
.vela-news-topic {
    font-weight: 600;
    color: ${t.fg.muted};
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}
.vela-news-topic[data-cat='crypto'] { color: color-mix(in srgb, ${t.accent} 78%, ${t.fg.muted}); }
.vela-news-fresh {
    margin-inline-start: auto;
    padding: 1px 6px;
    border-radius: ${t.radius.sm};
    background: color-mix(in srgb, ${t.up} 16%, transparent);
    color: ${t.up};
    font-size: 9.5px;
    font-weight: 700;
    letter-spacing: 0.04em;
    text-transform: uppercase;
}
.vela-news-author-row {
    display: flex;
    align-items: center;
    gap: 9px;
    min-width: 0;
}
.vela-news-avatar {
    width: 28px;
    height: 28px;
    flex: none;
    border-radius: ${t.radius.md};
    background: ${t.surface.elev};
    border: 1px solid ${t.border};
    color: ${t.fg.bright};
    font-size: 10.5px;
    font-weight: 800;
    letter-spacing: 0.03em;
    display: inline-flex;
    align-items: center;
    justify-content: center;
}
.vela-news-avatar[data-cat='crypto'] {
    background: color-mix(in srgb, ${t.accent} 14%, ${t.surface.sunken});
    border-color: color-mix(in srgb, ${t.accent} 28%, ${t.border});
    color: ${t.accent};
}
.vela-news-avatar[data-cat='stocks'] {
    background: color-mix(in srgb, ${t.up} 12%, ${t.surface.sunken});
    border-color: color-mix(in srgb, ${t.up} 26%, ${t.border});
    color: ${t.up};
}
.vela-news-author-meta {
    flex: 1 1 auto;
    min-width: 0;
    display: flex;
    align-items: center;
    gap: 5px;
    flex-wrap: nowrap;
}
.vela-news-source {
    font-size: 12.5px;
    font-weight: 700;
    color: ${t.fg.bright};
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}
.vela-news-verified {
    display: inline-flex;
    align-items: center;
    color: ${t.accent};
    flex: none;
}
.vela-news-handle {
    font-size: 11.5px;
    color: ${t.fg.muted};
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}
.vela-news-time {
    font-size: 11.5px;
    color: ${t.fg.muted};
    flex: none;
    white-space: nowrap;
    font-variant-numeric: tabular-nums;
}
.vela-news-body {
    padding-inline-start: 37px;
    display: flex;
    flex-direction: column;
    gap: 5px;
}
.vela-news-headline {
    margin: 0;
    font-size: 13px;
    font-weight: 600;
    line-height: 1.42;
    color: ${t.fg.bright};
}
.vela-news-snippet {
    margin: 0;
    font-size: 12px;
    line-height: 1.46;
    color: ${t.fg};
    display: -webkit-box;
    -webkit-line-clamp: 3;
    -webkit-box-orient: vertical;
    overflow: hidden;
}
.vela-news-foot {
    display: flex;
    align-items: center;
    gap: 8px;
    padding-top: 2px;
}
.vela-news-linkurl {
    font-size: 11.5px;
    color: ${t.fg.muted};
    text-decoration: underline;
    text-underline-offset: 2px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    max-width: 72%;
}
.vela-news-card:hover .vela-news-linkurl { color: ${t.accent}; }
.vela-news-catpill {
    margin-inline-start: auto;
    padding: 1px 7px;
    border-radius: 999px;
    background: ${t.surface.sunken};
    border: 1px solid ${t.border.soft};
    font-size: 10px;
    font-weight: 600;
    color: ${t.fg.muted};
    flex: none;
}
.vela-news-catpill[data-cat='stocks'] { color: ${t.up}; }
.vela-news-catpill[data-cat='crypto'] { color: ${t.accent}; }
.vela-news-state {
    margin: 24px 14px;
    padding: 18px 14px;
    border-radius: ${t.radius.md};
    border: 1px dashed ${t.border};
    text-align: center;
    color: ${t.fg.muted};
    font-size: 12px;
    line-height: 1.45;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 10px;
}
.vela-news-retry {
    all: unset;
    box-sizing: border-box;
    padding: 5px 14px;
    border-radius: ${t.radius.md};
    background: ${t.hover.strong};
    color: ${t.fg.bright};
    font-size: 12px;
    font-weight: 600;
    cursor: pointer;
    transition: background ${t.dur.fast} ${t.ease}, transform ${t.dur.fast} ${t.ease};
}
.vela-news-retry:hover { background: ${t.border.strong}; }
.vela-news-retry:active { transform: scale(0.96); }

}`;

const TEXT = {
    title: msg('widget.news.title', 'News'),
    tabAll: msg('widget.news.tabAll', 'All'),
    tabCrypto: msg('widget.news.tabCrypto', 'Crypto'),
    tabStocks: msg('widget.news.tabStocks', 'US equities & earnings'),
    tabAi: msg('widget.news.tabAi', 'AI & semis equities'),
    tabMacro: msg('widget.news.tabMacro', 'Macro & rates'),
    sortLatest: msg('widget.news.sortLatest', 'Latest'),
    sortTop: msg('widget.news.sortTop', 'Top moves'),
    searchPlaceholder: msg('widget.news.searchPlaceholder', 'Search posts, tickers, or sources…'),
    refresh: msg('widget.news.refresh', 'Refresh live feed'),
    loading: msg('widget.news.loading', 'Streaming live headlines…'),
    empty: msg('widget.news.empty', 'No live posts match your filter.'),
    failed: msg('widget.news.failed', 'Could not reach live news feeds right now. Check your network connection and retry.'),
    retry: msg('widget.news.retry', 'Retry'),
    articleCount: msg('widget.news.articleCount', '{count} posts'),
    liveBadge: msg('widget.news.liveBadge', 'LIVE'),
    newPostsPill: msg('widget.news.newPostsPill', '{count} new posts'),
    newTag: msg('widget.news.newTag', 'NEW'),
    justNow: msg('widget.news.justNow', 'now'),
    minutesAgo: msg('widget.news.minutesAgo', '{n}m'),
    hoursAgo: msg('widget.news.hoursAgo', '{n}h'),
    daysAgo: msg('widget.news.daysAgo', '{n}d'),
    catCrypto: msg('widget.news.catCrypto', 'Crypto'),
    catStocks: msg('widget.news.catStocks', 'Equities'),
    topicAi: msg('widget.news.topicAi', '# AI & semis equities'),
    topicMacro: msg('widget.news.topicMacro', '# Macro, Fed & tariffs'),
    topicCrypto: msg('widget.news.topicCrypto', '# Crypto & on-chain'),
    topicEquities: msg('widget.news.topicEquities', '# US equities & earnings'),
};

export const NEWS_TITLE = TEXT.title;

export type NewsCategory = 'crypto' | 'stocks';
export type NewsTab = 'all' | 'crypto' | 'stocks' | 'ai' | 'macro';
type NewsSort = 'latest' | 'top';

export interface NewsItem {
    id: string;
    title: string;
    summary: string;
    source: string;
    url: string;
    category: NewsCategory;
    publishedAt: number;
}

export interface NewsPanelOptions {
    /** Custom live feed loader (used by hosts or tests; defaults to free CryptoCompare & Yahoo Finance feeds). */
    fetchFeed?: (category: NewsCategory, signal?: AbortSignal) => Promise<NewsItem[]>;
    /** Override refresh cadence in ms while panel is mounted (default 45s; 0 disables auto-polling). */
    pollIntervalMs?: number;
}

const CRYPTOCOMPARE_URL = 'https://min-api.cryptocompare.com/data/v2/news/?lang=EN';
const COINDESK_RSS2JSON_URL = `https://api.rss2json.com/v1/api.json?rss_url=${encodeURIComponent('https://www.coindesk.com/arc/outboundfeeds/rss/')}`;
const COINTELEGRAPH_RSS2JSON_URL = `https://api.rss2json.com/v1/api.json?rss_url=${encodeURIComponent('https://cointelegraph.com/rss')}`;

const YAHOO_STOCKS_RSS =
    'https://feeds.finance.yahoo.com/rss/2.0/headline?s=%5EGSPC,AAPL,MSFT,NVDA,AMZN,GOOGL,META,TSLA,BTC-USD&region=US&lang=en-US';
const YAHOO_RSS2JSON_URL = `https://api.rss2json.com/v1/api.json?rss_url=${encodeURIComponent(YAHOO_STOCKS_RSS)}`;
const YAHOO_ALLORIGINS_URL = `https://api.allorigins.win/raw?url=${encodeURIComponent(YAHOO_STOCKS_RSS)}`;
const CNBC_STOCKS_RSS = 'https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=100003114';
const CNBC_RSS2JSON_URL = `https://api.rss2json.com/v1/api.json?rss_url=${encodeURIComponent(CNBC_STOCKS_RSS)}`;
const MARKETWATCH_RSS2JSON_URL = `https://api.rss2json.com/v1/api.json?rss_url=${encodeURIComponent('https://feeds.content.dowjones.io/public/rss/mw_realtimeheadlines')}`;

const AI_KW = /\b(ai|artificial intelligence|nvidia|nvda|semis?|semiconductor|chip|amd|tsmc|openai|anthropic|gpu|compute|hyperscaler|data center|llm)\b/i;
const MACRO_KW = /\b(fed|fomc|powell|rate|cpi|ppi|inflation|treasury|yield|tariff|trade|payroll|jobs|gdp|recession|central bank|ecb|boj|bond|macro)\b/i;

function classifyTopic(item: NewsItem): 'ai' | 'macro' | 'crypto' | 'stocks' {
    const text = `${item.title} ${item.summary}`;
    if (AI_KW.test(text)) return 'ai';
    if (MACRO_KW.test(text)) return 'macro';
    return item.category === 'crypto' ? 'crypto' : 'stocks';
}

function sourceInitials(source: string): string {
    const words = source.replace(/[^a-zA-Z0-9\s]/g, ' ').trim().split(/\s+/).filter(Boolean);
    if (words.length >= 2) return `${words[0]![0]!}${words[1]![0]!}`.toUpperCase();
    return source.slice(0, 2).toUpperCase() || 'NW';
}

function sourceHandle(source: string): string {
    const slug = source.toLowerCase().replace(/[^a-z0-9]+/g, '');
    return `@${slug || 'newsdesk'}`;
}

function compactUrlPreview(rawUrl: string): string {
    try {
        const u = new URL(rawUrl);
        const host = u.hostname.replace(/^www\./, '');
        const path = u.pathname && u.pathname !== '/' ? u.pathname : '';
        const joined = `${host}${path}`;
        return joined.length > 38 ? `${joined.slice(0, 35)}…` : joined;
    } catch {
        return rawUrl;
    }
}

function safeHttpUrl(raw: unknown): string | null {
    if (typeof raw !== 'string') return null;
    try {
        const u = new URL(raw);
        return u.protocol === 'https:' || u.protocol === 'http:' ? u.toString() : null;
    } catch {
        return null;
    }
}

function cleanText(raw: unknown): string {
    if (typeof raw !== 'string') return '';
    return raw
        .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
        .replace(/<[^>]+>/g, ' ')
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&#39;|&apos;/g, "'")
        .replace(/\s+/g, ' ')
        .trim();
}

function parseTimestamp(raw: unknown, fallback = Date.now()): number {
    if (typeof raw === 'number' && Number.isFinite(raw)) return raw > 1e12 ? raw : raw * 1000;
    if (typeof raw === 'string' && raw.trim()) {
        const normalized = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(raw) ? raw.replace(' ', 'T') + 'Z' : raw;
        const ms = Date.parse(normalized);
        if (Number.isFinite(ms)) return ms;
    }
    return fallback;
}

/** Parse CryptoCompare `/data/v2/news/` payload into normalized news items. */
export function parseCryptoCompareNews(payload: unknown): NewsItem[] {
    const list = (payload as { Data?: unknown[] } | null)?.Data;
    if (!Array.isArray(list)) return [];
    const out: NewsItem[] = [];
    for (const row of list) {
        if (!row || typeof row !== 'object') continue;
        const r = row as Record<string, unknown>;
        const title = cleanText(r.title);
        const url = safeHttpUrl(r.url ?? r.guid);
        if (!title || !url) continue;
        const srcInfo = r.source_info as { name?: unknown } | undefined;
        const source = cleanText(srcInfo?.name ?? r.source) || 'CryptoCompare';
        out.push({
            id: String(r.id ?? url),
            title,
            summary: cleanText(r.body),
            source,
            url,
            category: 'crypto',
            publishedAt: parseTimestamp(r.published_on),
        });
    }
    return out;
}

/** Parse rss2json payload (`{ status, feed, items }`) into normalized news items. */
export function parseRssJsonNews(payload: unknown, category: NewsCategory, defaultSource: string): NewsItem[] {
    const p = payload as { status?: string; feed?: { title?: string }; items?: unknown[] } | null;
    if (!p || !Array.isArray(p.items)) return [];
    const out: NewsItem[] = [];
    for (const row of p.items) {
        if (!row || typeof row !== 'object') continue;
        const r = row as Record<string, unknown>;
        const title = cleanText(r.title);
        const url = safeHttpUrl(r.link ?? r.guid);
        if (!title || !url) continue;
        const author = cleanText(r.author);
        out.push({
            id: String(r.guid ?? url),
            title,
            summary: cleanText(r.description ?? r.content),
            source: author || defaultSource,
            url,
            category,
            publishedAt: parseTimestamp(r.pubDate),
        });
    }
    return out;
}

/** Parse standard RSS XML (e.g. Yahoo Finance headline RSS) into normalized news items. */
export function parseRssXmlNews(xml: string, category: NewsCategory, defaultSource: string): NewsItem[] {
    if (!xml || typeof xml !== 'string') return [];
    const out: NewsItem[] = [];
    const items = xml.match(/<item\b[\s\S]*?<\/item>/gi) ?? [];
    const tag = (block: string, name: string): string => {
        const m = block.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)<\\/${name}>`, 'i'));
        return m ? cleanText(m[1]) : '';
    };
    for (const block of items) {
        const title = tag(block, 'title');
        const url = safeHttpUrl(tag(block, 'link') || tag(block, 'guid'));
        if (!title || !url) continue;
        out.push({
            id: tag(block, 'guid') || url,
            title,
            summary: tag(block, 'description'),
            source: tag(block, 'source') || defaultSource,
            url,
            category,
            publishedAt: parseTimestamp(tag(block, 'pubDate')),
        });
    }
    return out;
}

async function fetchJson(url: string, signal?: AbortSignal): Promise<unknown> {
    const res = await fetch(url, { signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
}

async function fetchText(url: string, signal?: AbortSignal): Promise<string> {
    const res = await fetch(url, { signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.text();
}

function mergeNews(items: readonly NewsItem[]): NewsItem[] {
    const seen = new Set<string>();
    const merged: NewsItem[] = [];
    for (const item of items) {
        const key = item.title.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        merged.push(item);
    }
    merged.sort((a, b) => b.publishedAt - a.publishedAt);
    return merged;
}

/** Fetch live headlines from free public APIs with fallbacks per category. */
export async function fetchDefaultNews(category: NewsCategory, signal?: AbortSignal): Promise<NewsItem[]> {
    if (category === 'crypto') {
        const results = await Promise.allSettled([
            fetchJson(CRYPTOCOMPARE_URL, signal).then((p) => parseCryptoCompareNews(p)),
            fetchJson(COINDESK_RSS2JSON_URL, signal).then((p) => parseRssJsonNews(p, 'crypto', 'CoinDesk')),
            fetchJson(COINTELEGRAPH_RSS2JSON_URL, signal).then((p) => parseRssJsonNews(p, 'crypto', 'CoinTelegraph')),
        ]);
        if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
        const items: NewsItem[] = [];
        for (const r of results) {
            if (r.status === 'fulfilled') items.push(...r.value);
        }
        if (items.length > 0) return mergeNews(items).slice(0, 35);
        throw new Error('No crypto news available');
    }

    // US Stocks: Yahoo Finance primary -> Yahoo XML raw proxy -> CNBC / MarketWatch parallel fallbacks
    try {
        const [yahooRes, cnbcRes, mwRes] = await Promise.allSettled([
            fetchJson(YAHOO_RSS2JSON_URL, signal).then((p) => parseRssJsonNews(p, 'stocks', 'Yahoo Finance')),
            fetchJson(CNBC_RSS2JSON_URL, signal).then((p) => parseRssJsonNews(p, 'stocks', 'CNBC')),
            fetchJson(MARKETWATCH_RSS2JSON_URL, signal).then((p) => parseRssJsonNews(p, 'stocks', 'MarketWatch')),
        ]);
        if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
        const items: NewsItem[] = [];
        for (const r of [yahooRes, cnbcRes, mwRes]) {
            if (r.status === 'fulfilled') items.push(...r.value);
        }
        if (items.length > 0) return mergeNews(items).slice(0, 35);
    } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') throw err;
    }

    try {
        const yahooXml = parseRssXmlNews(await fetchText(YAHOO_ALLORIGINS_URL, signal), 'stocks', 'Yahoo Finance');
        if (yahooXml.length > 0) return yahooXml.slice(0, 35);
    } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') throw err;
    }

    const cnbc = parseRssJsonNews(await fetchJson(CNBC_RSS2JSON_URL, signal), 'stocks', 'CNBC');
    if (cnbc.length > 0) return cnbc.slice(0, 35);
    throw new Error('No US stock news available');
}

function relevanceScore(item: NewsItem): number {
    const topic = classifyTopic(item);
    let score = item.publishedAt / 1_000_000;
    if (topic === 'macro' || topic === 'ai') score += 50;
    if (item.summary.length > 40) score += 20;
    return score;
}

class NewsPanelView {
    private readonly doc: Document;
    private readonly root: HTMLElement;
    private readonly tabBtns = new Map<NewsTab, HTMLButtonElement>();
    private readonly searchInput: HTMLInputElement;
    private readonly sortBtn: HTMLButtonElement;
    private readonly refreshBtn: HTMLButtonElement;
    private readonly liveLabelEl: HTMLElement;
    private readonly countEl: HTMLElement;
    private readonly newPillBtn: HTMLButtonElement;
    private readonly listEl: HTMLElement;
    private activeTab: NewsTab = 'all';
    private sortMode: NewsSort = 'latest';
    private query = '';
    private items: NewsItem[] = [];
    private pendingItems: NewsItem[] | null = null;
    private freshIds = new Set<string>();
    private loading = false;
    private hasError = false;
    private abort: AbortController | null = null;
    private pollTimer: ReturnType<typeof setInterval> | null = null;
    private lastLoadedAt = 0;
    private loadingDispose: (() => void) | null = null;

    constructor(
        private readonly ctx: WidgetContext,
        host: HTMLElement,
        private readonly fetchFeed: (category: NewsCategory, signal?: AbortSignal) => Promise<NewsItem[]>,
        private readonly pollIntervalMs: number,
    ) {
        this.doc = host.ownerDocument;
        injectChromeStyles(STYLE_ID, CSS_TEXT, this.doc);
        host.style.padding = '0';
        host.style.overflow = 'hidden';

        this.root = this.doc.createElement('div');
        this.root.className = 'vela-news';

        const bar = this.doc.createElement('div');
        bar.className = 'vela-news-bar';

        const topRow = this.doc.createElement('div');
        topRow.className = 'vela-news-toprow';

        const livePill = this.doc.createElement('span');
        livePill.className = 'vela-news-livepill';
        const liveDot = this.doc.createElement('span');
        liveDot.className = 'vela-news-livedot';
        this.liveLabelEl = this.doc.createElement('span');
        this.liveLabelEl.textContent = this.t(TEXT.liveBadge);
        livePill.append(liveDot, this.liveLabelEl);

        this.countEl = this.doc.createElement('span');
        this.countEl.className = 'vela-news-meta-text';

        const spacer = this.doc.createElement('span');
        spacer.className = 'vela-news-spacer';

        this.sortBtn = this.doc.createElement('button');
        this.sortBtn.type = 'button';
        this.sortBtn.className = 'vela-news-sort';
        this.sortBtn.textContent = `${this.t(TEXT.sortLatest)} ▾`;
        this.sortBtn.addEventListener('click', () => this.toggleSort());

        this.refreshBtn = this.doc.createElement('button');
        this.refreshBtn.type = 'button';
        this.refreshBtn.className = 'vela-news-refresh';
        this.refreshBtn.title = this.t(TEXT.refresh);
        this.refreshBtn.setAttribute('aria-label', this.t(TEXT.refresh));
        this.refreshBtn.appendChild(iconEl('refresh', this.doc));
        this.refreshBtn.addEventListener('click', () => void this.load(true));

        topRow.append(livePill, this.countEl, spacer, this.sortBtn, this.refreshBtn);

        const searchWrap = this.doc.createElement('label');
        searchWrap.className = 'vela-news-search-wrap';
        this.searchInput = this.doc.createElement('input');
        this.searchInput.type = 'search';
        this.searchInput.className = 'vela-news-search';
        this.searchInput.placeholder = this.t(TEXT.searchPlaceholder);
        this.searchInput.addEventListener('input', () => {
            this.query = this.searchInput.value.trim().toLowerCase();
            this.renderList();
        });
        searchWrap.append(iconEl('news-search', this.doc), this.searchInput);

        const tabsRow = this.doc.createElement('div');
        tabsRow.className = 'vela-news-tabs-row';

        const addTab = (id: NewsTab, label: MessageLike): void => {
            const btn = this.doc.createElement('button');
            btn.type = 'button';
            btn.className = 'vela-news-tab';
            btn.dataset.tab = id;
            btn.dataset.active = id === this.activeTab ? '1' : '0';
            btn.textContent = this.t(label);
            btn.addEventListener('click', () => this.setTab(id));
            this.tabBtns.set(id, btn);
            tabsRow.appendChild(btn);
        };
        addTab('all', TEXT.tabAll);
        addTab('ai', TEXT.tabAi);
        addTab('macro', TEXT.tabMacro);
        addTab('crypto', TEXT.tabCrypto);
        addTab('stocks', TEXT.tabStocks);

        bar.append(topRow, searchWrap, tabsRow);

        const stage = this.doc.createElement('div');
        stage.className = 'vela-news-stage';

        this.newPillBtn = this.doc.createElement('button');
        this.newPillBtn.type = 'button';
        this.newPillBtn.className = 'vela-news-newpill';
        this.newPillBtn.hidden = true;
        this.newPillBtn.addEventListener('click', () => this.applyPendingUpdates());

        this.listEl = this.doc.createElement('div');
        this.listEl.className = 'vela-news-list';

        stage.append(this.newPillBtn, this.listEl);
        this.root.append(bar, stage);
        host.appendChild(this.root);

        if (this.pollIntervalMs > 0) {
            this.pollTimer = setInterval(() => {
                if (this.ctx.panels.openId() === 'news') void this.load(true, true);
            }, this.pollIntervalMs);
        }

        void this.load(true, false);
    }

    onOpen(): void {
        if (this.items.length === 0 || Date.now() - this.lastLoadedAt > 45_000) {
            void this.load(false, false);
        }
    }

    relocalize(): void {
        this.tabBtns.get('all')!.textContent = this.t(TEXT.tabAll);
        this.tabBtns.get('ai')!.textContent = this.t(TEXT.tabAi);
        this.tabBtns.get('macro')!.textContent = this.t(TEXT.tabMacro);
        this.tabBtns.get('crypto')!.textContent = this.t(TEXT.tabCrypto);
        this.tabBtns.get('stocks')!.textContent = this.t(TEXT.tabStocks);
        this.liveLabelEl.textContent = this.t(TEXT.liveBadge);
        this.sortBtn.textContent = `${this.t(this.sortMode === 'latest' ? TEXT.sortLatest : TEXT.sortTop)} ▾`;
        this.refreshBtn.title = this.t(TEXT.refresh);
        this.refreshBtn.setAttribute('aria-label', this.t(TEXT.refresh));
        this.searchInput.placeholder = this.t(TEXT.searchPlaceholder);
        this.renderList();
    }

    destroy(): void {
        this.loadingDispose?.();
        this.loadingDispose = null;
        this.abort?.abort();
        this.abort = null;
        if (this.pollTimer !== null) {
            clearInterval(this.pollTimer);
            this.pollTimer = null;
        }
        this.root.remove();
    }

    private t(text: MessageLike, values?: MessageArgs): string {
        return textOf(this.ctx.i18n ?? null, text, values);
    }

    private setTab(tab: NewsTab): void {
        this.activeTab = tab;
        for (const [id, btn] of this.tabBtns) btn.dataset.active = id === tab ? '1' : '0';
        this.renderList();
    }

    private toggleSort(): void {
        this.sortMode = this.sortMode === 'latest' ? 'top' : 'latest';
        this.sortBtn.textContent = `${this.t(this.sortMode === 'latest' ? TEXT.sortLatest : TEXT.sortTop)} ▾`;
        this.renderList();
    }

    private applyPendingUpdates(): void {
        if (this.pendingItems) {
            this.items = this.pendingItems;
            this.pendingItems = null;
        }
        this.newPillBtn.hidden = true;
        this.listEl.scrollTop = 0;
        this.renderList();
    }

    private showNewPill(count: number): void {
        if (count <= 0) {
            this.newPillBtn.hidden = true;
            return;
        }
        this.newPillBtn.replaceChildren(
            iconEl('news-arrow-up', this.doc),
            this.doc.createTextNode(this.t(TEXT.newPostsPill, { count })),
        );
        this.newPillBtn.hidden = false;
    }

    private async load(force: boolean, background = false): Promise<void> {
        if (this.loading && !force) return;
        this.abort?.abort();
        const ctrl = new AbortController();
        this.abort = ctrl;
        this.loading = true;
        this.hasError = false;
        this.syncLoadingUi();
        if (!background || this.items.length === 0) this.renderList();

        try {
            const [cryptoRes, stocksRes] = await Promise.allSettled([
                this.fetchFeed('crypto', ctrl.signal),
                this.fetchFeed('stocks', ctrl.signal),
            ]);
            if (ctrl.signal.aborted) return;
            const collected: NewsItem[] = [];
            if (cryptoRes.status === 'fulfilled') collected.push(...cryptoRes.value);
            if (stocksRes.status === 'fulfilled') collected.push(...stocksRes.value);
            if (collected.length === 0 && (cryptoRes.status === 'rejected' || stocksRes.status === 'rejected')) {
                this.hasError = true;
            } else {
                const merged = mergeNews(collected);
                const prevIds = new Set(this.items.map((x) => x.id));
                const added = this.items.length > 0 ? merged.filter((x) => !prevIds.has(x.id)) : [];
                this.lastLoadedAt = Date.now();
                if (background && added.length > 0 && this.listEl.scrollTop > 40) {
                    this.pendingItems = merged;
                    for (const item of added) this.freshIds.add(item.id);
                    this.showNewPill(added.length);
                } else {
                    for (const item of added) this.freshIds.add(item.id);
                    this.items = merged;
                    this.pendingItems = null;
                    this.newPillBtn.hidden = true;
                }
            }
        } catch (err) {
            if ((err as { name?: string })?.name === 'AbortError') return;
            this.hasError = true;
        } finally {
            if (this.abort === ctrl) {
                this.loading = false;
                this.syncLoadingUi();
                this.renderList();
            }
        }
    }

    private syncLoadingUi(): void {
        this.refreshBtn.disabled = this.loading;
        this.refreshBtn.dataset.loading = this.loading ? '1' : '0';
    }

    private formatAgo(ts: number): string {
        const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
        if (diffSec < 60) return this.t(TEXT.justNow);
        const mins = Math.floor(diffSec / 60);
        if (mins < 60) return this.t(TEXT.minutesAgo, { n: mins });
        const hrs = Math.floor(mins / 60);
        if (hrs < 24) return this.t(TEXT.hoursAgo, { n: hrs });
        return this.t(TEXT.daysAgo, { n: Math.floor(hrs / 24) });
    }

    private topicLabel(item: NewsItem): string {
        const topic = classifyTopic(item);
        if (topic === 'ai') return this.t(TEXT.topicAi);
        if (topic === 'macro') return this.t(TEXT.topicMacro);
        return this.t(topic === 'crypto' ? TEXT.topicCrypto : TEXT.topicEquities);
    }

    private visibleItems(): NewsItem[] {
        const filtered = this.items.filter((item) => {
            if (this.activeTab === 'crypto' && item.category !== 'crypto') return false;
            if (this.activeTab === 'stocks' && item.category !== 'stocks') return false;
            if (this.activeTab === 'ai' && classifyTopic(item) !== 'ai') return false;
            if (this.activeTab === 'macro' && classifyTopic(item) !== 'macro') return false;
            if (!this.query) return true;
            return (
                item.title.toLowerCase().includes(this.query) ||
                item.summary.toLowerCase().includes(this.query) ||
                item.source.toLowerCase().includes(this.query)
            );
        });
        if (this.sortMode === 'top') {
            return [...filtered].sort((a, b) => relevanceScore(b) - relevanceScore(a));
        }
        return filtered;
    }

    private renderList(): void {
        this.loadingDispose?.();
        this.loadingDispose = null;
        this.listEl.replaceChildren();
        const visible = this.visibleItems();
        this.countEl.textContent = this.loading && this.items.length === 0
            ? this.t(TEXT.loading)
            : this.t(TEXT.articleCount, { count: visible.length });

        if (this.loading && this.items.length === 0) {
            const box = this.doc.createElement('div');
            box.className = 'vela-news-state';
            box.style.display = 'flex';
            box.style.flexDirection = 'column';
            box.style.alignItems = 'center';
            box.style.gap = '10px';
            const animWrap = this.doc.createElement('div');
            animWrap.className = 'vela-news-loading-logo';
            this.loadingDispose = mountMedusaLoadingContent(animWrap, {
                channel: 'news-loading',
                size: '68px',
                showLabel: true,
                i18n: this.ctx.i18n,
            });
            const msgEl = this.doc.createElement('div');
            msgEl.textContent = this.t(TEXT.loading);
            box.append(animWrap, msgEl);
            this.listEl.appendChild(box);
            return;
        }

        if (visible.length === 0) {
            const box = this.doc.createElement('div');
            box.className = 'vela-news-state';
            const msgEl = this.doc.createElement('div');
            msgEl.textContent = this.t(this.hasError ? TEXT.failed : TEXT.empty);
            box.appendChild(msgEl);
            if (this.hasError) {
                const retry = this.doc.createElement('button');
                retry.type = 'button';
                retry.className = 'vela-news-retry';
                retry.textContent = this.t(TEXT.retry);
                retry.addEventListener('click', () => void this.load(true));
                box.appendChild(retry);
            }
            this.listEl.appendChild(box);
            return;
        }

        for (const item of visible) {
            const card = this.doc.createElement('a');
            card.className = 'vela-news-card';
            card.href = item.url;
            card.target = '_blank';
            card.rel = 'noopener noreferrer';
            card.dataset.category = item.category;

            const topicRow = this.doc.createElement('div');
            topicRow.className = 'vela-news-topic-row';
            const topicEl = this.doc.createElement('span');
            topicEl.className = 'vela-news-topic';
            topicEl.dataset.cat = item.category;
            topicEl.textContent = this.topicLabel(item);
            topicRow.appendChild(topicEl);

            if (this.freshIds.has(item.id)) {
                const fresh = this.doc.createElement('span');
                fresh.className = 'vela-news-fresh';
                fresh.textContent = this.t(TEXT.newTag);
                topicRow.appendChild(fresh);
            }

            const authorRow = this.doc.createElement('div');
            authorRow.className = 'vela-news-author-row';

            const avatar = this.doc.createElement('span');
            avatar.className = 'vela-news-avatar';
            avatar.dataset.cat = item.category;
            avatar.textContent = sourceInitials(item.source);

            const authorMeta = this.doc.createElement('div');
            authorMeta.className = 'vela-news-author-meta';

            const src = this.doc.createElement('span');
            src.className = 'vela-news-source';
            src.textContent = item.source;

            const verified = this.doc.createElement('span');
            verified.className = 'vela-news-verified';
            verified.appendChild(iconEl('news-verified', this.doc));

            const handle = this.doc.createElement('span');
            handle.className = 'vela-news-handle';
            handle.textContent = sourceHandle(item.source);

            const time = this.doc.createElement('span');
            time.className = 'vela-news-time';
            time.textContent = `· ${this.formatAgo(item.publishedAt)}`;

            authorMeta.append(src, verified, handle, time);
            authorRow.append(avatar, authorMeta);

            const body = this.doc.createElement('div');
            body.className = 'vela-news-body';

            const headline = this.doc.createElement('h4');
            headline.className = 'vela-news-headline';
            headline.textContent = item.title;
            body.appendChild(headline);

            if (item.summary && item.summary.toLowerCase() !== item.title.toLowerCase()) {
                const snippet = this.doc.createElement('p');
                snippet.className = 'vela-news-snippet';
                snippet.textContent = item.summary;
                body.appendChild(snippet);
            }

            const foot = this.doc.createElement('div');
            foot.className = 'vela-news-foot';
            const linkUrl = this.doc.createElement('span');
            linkUrl.className = 'vela-news-linkurl';
            linkUrl.textContent = compactUrlPreview(item.url);

            const catPill = this.doc.createElement('span');
            catPill.className = 'vela-news-catpill';
            catPill.dataset.cat = item.category;
            catPill.textContent = this.t(item.category === 'crypto' ? TEXT.catCrypto : TEXT.catStocks);

            foot.append(linkUrl, catPill);
            body.appendChild(foot);

            card.append(topicRow, authorRow, body);
            this.listEl.appendChild(card);
        }
    }
}

/** Register the Market News panel on the right sidebar (below Watchlist and Pine Editor). */
export function registerNewsPanel(opts: NewsPanelOptions = {}): () => void {
    const fetchFeed = opts.fetchFeed ?? fetchDefaultNews;
    const pollIntervalMs = opts.pollIntervalMs ?? 45_000;
    const desc: SidePanelDescriptor = {
        id: 'news',
        title: TEXT.title,
        icon: 'news',
        order: 40,
        width: 356,
        resizable: true,
        minWidth: 280,
        maxWidth: 580,
        mount(ctx: WidgetContext, body: HTMLElement): SidePanelHandle {
            const view = new NewsPanelView(ctx, body, fetchFeed, pollIntervalMs);
            return {
                onOpen: () => {
                    view.relocalize();
                    view.onOpen();
                },
                destroy: () => view.destroy(),
            };
        },
    };
    return registerSidePanel(desc);
}
