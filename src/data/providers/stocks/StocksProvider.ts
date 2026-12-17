import type { OHLCV } from '../../../core/model/ohlcv';
import type { BarRange, SymbolInfo } from '../../../core/ports/MarketDataFeed';
import type { DataProvider, ProviderCapabilities, ProviderInfo, SymbolDescriptor } from '../../../core/ports/DataProvider';
import type { Unsubscribe } from '../../../core/util/types';
import {
    fetchGeminiStockBars,
    readGeminiKeyForMarket,
    readMarketAiPaceMs,
    type GeminiTextGenerator,
} from './gemini-market';

export interface CloudConnectionConfig {
    url: string;
    token?: string;
}

const CLOUD_STORAGE_KEY = 'vela-gloom-cloud-v1';

/** Read optional Gloom Cloud override `{ url, token }` saved in browser storage. */
export function readCloudConnectionConfig(): CloudConnectionConfig | null {
    try {
        if (typeof localStorage === 'undefined' || typeof localStorage.getItem !== 'function') return null;
        const raw = localStorage.getItem(CLOUD_STORAGE_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw) as Partial<CloudConnectionConfig>;
        const url = typeof parsed.url === 'string' ? parsed.url.trim() : '';
        if (!url) return null;
        return {
            url,
            ...(typeof parsed.token === 'string' && parsed.token.trim() ? { token: parsed.token.trim() } : {}),
        };
    } catch {
        return null;
    }
}

/** Persist optional Gloom Cloud endpoint/token override. */
export function writeCloudConnectionConfig(cfg: CloudConnectionConfig | null): void {
    try {
        if (typeof localStorage === 'undefined') return;
        if (!cfg || !cfg.url.trim()) localStorage.removeItem(CLOUD_STORAGE_KEY);
        else localStorage.setItem(CLOUD_STORAGE_KEY, JSON.stringify({ url: cfg.url.trim(), ...(cfg.token?.trim() ? { token: cfg.token.trim() } : {}) }));
    } catch {
        /* ignore storage errors */
    }
}

export const CURATED_US_EQUITIES: readonly SymbolDescriptor[] = [
    // Mega-cap & core US equities
    { ticker: 'AAPL', description: 'Apple Inc.', type: 'stock', prefix: 'NASDAQ' },
    { ticker: 'MSFT', description: 'Microsoft Corp.', type: 'stock', prefix: 'NASDAQ' },
    { ticker: 'NVDA', description: 'NVIDIA Corp.', type: 'stock', prefix: 'NASDAQ' },
    { ticker: 'AMZN', description: 'Amazon.com Inc.', type: 'stock', prefix: 'NASDAQ' },
    { ticker: 'GOOGL', description: 'Alphabet Inc. (Class A)', type: 'stock', prefix: 'NASDAQ' },
    { ticker: 'META', description: 'Meta Platforms Inc.', type: 'stock', prefix: 'NASDAQ' },
    { ticker: 'TSLA', description: 'Tesla Inc.', type: 'stock', prefix: 'NASDAQ' },
    { ticker: 'AVGO', description: 'Broadcom Inc.', type: 'stock', prefix: 'NASDAQ' },
    { ticker: 'BRK-B', description: 'Berkshire Hathaway Inc.', type: 'stock', prefix: 'NYSE' },
    { ticker: 'JPM', description: 'JPMorgan Chase & Co.', type: 'stock', prefix: 'NYSE' },
    { ticker: 'LLY', description: 'Eli Lilly & Co.', type: 'stock', prefix: 'NYSE' },
    { ticker: 'V', description: 'Visa Inc.', type: 'stock', prefix: 'NYSE' },
    { ticker: 'MA', description: 'Mastercard Inc.', type: 'stock', prefix: 'NYSE' },
    { ticker: 'UNH', description: 'UnitedHealth Group Inc.', type: 'stock', prefix: 'NYSE' },
    { ticker: 'XOM', description: 'Exxon Mobil Corp.', type: 'stock', prefix: 'NYSE' },
    { ticker: 'COST', description: 'Costco Wholesale Corp.', type: 'stock', prefix: 'NASDAQ' },
    { ticker: 'WMT', description: 'Walmart Inc.', type: 'stock', prefix: 'NYSE' },
    { ticker: 'HD', description: 'Home Depot Inc.', type: 'stock', prefix: 'NYSE' },
    { ticker: 'PG', description: 'Procter & Gamble Co.', type: 'stock', prefix: 'NYSE' },
    { ticker: 'JNJ', description: 'Johnson & Johnson', type: 'stock', prefix: 'NYSE' },
    { ticker: 'NFLX', description: 'Netflix Inc.', type: 'stock', prefix: 'NASDAQ' },
    { ticker: 'ORCL', description: 'Oracle Corp.', type: 'stock', prefix: 'NYSE' },
    { ticker: 'AMD', description: 'Advanced Micro Devices Inc.', type: 'stock', prefix: 'NASDAQ' },
    { ticker: 'CRM', description: 'Salesforce Inc.', type: 'stock', prefix: 'NYSE' },
    { ticker: 'PLTR', description: 'Palantir Technologies Inc.', type: 'stock', prefix: 'NASDAQ' },
    { ticker: 'INTC', description: 'Intel Corp.', type: 'stock', prefix: 'NASDAQ' },
    { ticker: 'CSCO', description: 'Cisco Systems Inc.', type: 'stock', prefix: 'NASDAQ' },
    { ticker: 'ADBE', description: 'Adobe Inc.', type: 'stock', prefix: 'NASDAQ' },
    { ticker: 'QCOM', description: 'Qualcomm Inc.', type: 'stock', prefix: 'NASDAQ' },
    { ticker: 'TXN', description: 'Texas Instruments Inc.', type: 'stock', prefix: 'NASDAQ' },
    { ticker: 'AMAT', description: 'Applied Materials Inc.', type: 'stock', prefix: 'NASDAQ' },
    { ticker: 'MU', description: 'Micron Technology Inc.', type: 'stock', prefix: 'NASDAQ' },
    { ticker: 'ARM', description: 'Arm Holdings plc', type: 'stock', prefix: 'NASDAQ' },
    { ticker: 'SMCI', description: 'Super Micro Computer Inc.', type: 'stock', prefix: 'NASDAQ' },
    { ticker: 'MRVL', description: 'Marvell Technology Inc.', type: 'stock', prefix: 'NASDAQ' },
    { ticker: 'ANET', description: 'Arista Networks Inc.', type: 'stock', prefix: 'NYSE' },
    { ticker: 'PANW', description: 'Palo Alto Networks Inc.', type: 'stock', prefix: 'NASDAQ' },
    { ticker: 'CRWD', description: 'CrowdStrike Holdings Inc.', type: 'stock', prefix: 'NASDAQ' },
    { ticker: 'SNOW', description: 'Snowflake Inc.', type: 'stock', prefix: 'NYSE' },
    { ticker: 'NOW', description: 'ServiceNow Inc.', type: 'stock', prefix: 'NYSE' },
    { ticker: 'DDOG', description: 'Datadog Inc.', type: 'stock', prefix: 'NASDAQ' },
    { ticker: 'UBER', description: 'Uber Technologies Inc.', type: 'stock', prefix: 'NYSE' },
    { ticker: 'SHOP', description: 'Shopify Inc.', type: 'stock', prefix: 'NYSE' },
    { ticker: 'COIN', description: 'Coinbase Global Inc.', type: 'stock', prefix: 'NASDAQ' },
    { ticker: 'MSTR', description: 'Strategy Inc.', type: 'stock', prefix: 'NASDAQ' },
    { ticker: 'HOOD', description: 'Robinhood Markets Inc.', type: 'stock', prefix: 'NASDAQ' },
    { ticker: 'SOFI', description: 'SoFi Technologies Inc.', type: 'stock', prefix: 'NASDAQ' },
    { ticker: 'PYPL', description: 'PayPal Holdings Inc.', type: 'stock', prefix: 'NASDAQ' },
    { ticker: 'BAC', description: 'Bank of America Corp.', type: 'stock', prefix: 'NYSE' },
    { ticker: 'GS', description: 'Goldman Sachs Group Inc.', type: 'stock', prefix: 'NYSE' },
    { ticker: 'MS', description: 'Morgan Stanley', type: 'stock', prefix: 'NYSE' },
    { ticker: 'WFC', description: 'Wells Fargo & Co.', type: 'stock', prefix: 'NYSE' },
    { ticker: 'C', description: 'Citigroup Inc.', type: 'stock', prefix: 'NYSE' },
    { ticker: 'BLK', description: 'BlackRock Inc.', type: 'stock', prefix: 'NYSE' },
    { ticker: 'SCHW', description: 'Charles Schwab Corp.', type: 'stock', prefix: 'NYSE' },
    { ticker: 'TGT', description: 'Target Corp.', type: 'stock', prefix: 'NYSE' },
    { ticker: 'NKE', description: 'NIKE Inc.', type: 'stock', prefix: 'NYSE' },
    { ticker: 'SBUX', description: 'Starbucks Corp.', type: 'stock', prefix: 'NASDAQ' },
    { ticker: 'MCD', description: 'McDonald\'s Corp.', type: 'stock', prefix: 'NYSE' },
    { ticker: 'DIS', description: 'Walt Disney Co.', type: 'stock', prefix: 'NYSE' },
    { ticker: 'KO', description: 'Coca-Cola Co.', type: 'stock', prefix: 'NYSE' },
    { ticker: 'PEP', description: 'PepsiCo Inc.', type: 'stock', prefix: 'NASDAQ' },
    { ticker: 'ABBV', description: 'AbbVie Inc.', type: 'stock', prefix: 'NYSE' },
    { ticker: 'MRK', description: 'Merck & Co. Inc.', type: 'stock', prefix: 'NYSE' },
    { ticker: 'PFE', description: 'Pfizer Inc.', type: 'stock', prefix: 'NYSE' },
    { ticker: 'TMO', description: 'Thermo Fisher Scientific Inc.', type: 'stock', prefix: 'NYSE' },
    { ticker: 'ISRG', description: 'Intuitive Surgical Inc.', type: 'stock', prefix: 'NASDAQ' },
    { ticker: 'CVX', description: 'Chevron Corp.', type: 'stock', prefix: 'NYSE' },
    { ticker: 'COP', description: 'ConocoPhillips', type: 'stock', prefix: 'NYSE' },
    { ticker: 'BA', description: 'Boeing Co.', type: 'stock', prefix: 'NYSE' },
    { ticker: 'CAT', description: 'Caterpillar Inc.', type: 'stock', prefix: 'NYSE' },
    { ticker: 'GE', description: 'GE Aerospace', type: 'stock', prefix: 'NYSE' },
    { ticker: 'LMT', description: 'Lockheed Martin Corp.', type: 'stock', prefix: 'NYSE' },
    { ticker: 'RTX', description: 'RTX Corp.', type: 'stock', prefix: 'NYSE' },
    { ticker: 'F', description: 'Ford Motor Co.', type: 'stock', prefix: 'NYSE' },
    { ticker: 'GM', description: 'General Motors Co.', type: 'stock', prefix: 'NYSE' },
    { ticker: 'TSM', description: 'Taiwan Semiconductor Manufacturing', type: 'stock', prefix: 'NYSE' },
    { ticker: 'ASML', description: 'ASML Holding N.V.', type: 'stock', prefix: 'NASDAQ' },
    { ticker: 'BABA', description: 'Alibaba Group Holding', type: 'stock', prefix: 'NYSE' },
    // Major US ETFs & Sector funds
    { ticker: 'SPY', description: 'SPDR S&P 500 ETF Trust', type: 'fund', prefix: 'AMEX' },
    { ticker: 'QQQ', description: 'Invesco QQQ Trust (Nasdaq 100)', type: 'fund', prefix: 'NASDAQ' },
    { ticker: 'IWM', description: 'iShares Russell 2000 ETF', type: 'fund', prefix: 'AMEX' },
    { ticker: 'DIA', description: 'SPDR Dow Jones Industrial Avg ETF', type: 'fund', prefix: 'AMEX' },
    { ticker: 'VOO', description: 'Vanguard S&P 500 ETF', type: 'fund', prefix: 'AMEX' },
    { ticker: 'VTI', description: 'Vanguard Total Stock Market ETF', type: 'fund', prefix: 'AMEX' },
    { ticker: 'SMH', description: 'VanEck Semiconductor ETF', type: 'fund', prefix: 'NASDAQ' },
    { ticker: 'ARKK', description: 'ARK Innovation ETF', type: 'fund', prefix: 'AMEX' },
    { ticker: 'XLK', description: 'Technology Select Sector SPDR Fund', type: 'fund', prefix: 'AMEX' },
    { ticker: 'XLF', description: 'Financial Select Sector SPDR Fund', type: 'fund', prefix: 'AMEX' },
    { ticker: 'XLE', description: 'Energy Select Sector SPDR Fund', type: 'fund', prefix: 'AMEX' },
    { ticker: 'XLV', description: 'Health Care Select Sector SPDR Fund', type: 'fund', prefix: 'AMEX' },
    { ticker: 'XLY', description: 'Consumer Discretionary Select SPDR', type: 'fund', prefix: 'AMEX' },
    { ticker: 'XLI', description: 'Industrial Select Sector SPDR Fund', type: 'fund', prefix: 'AMEX' },
    { ticker: 'XLP', description: 'Consumer Staples Select SPDR Fund', type: 'fund', prefix: 'AMEX' },
    { ticker: 'XLB', description: 'Materials Select Sector SPDR Fund', type: 'fund', prefix: 'AMEX' },
    { ticker: 'XLU', description: 'Utilities Select Sector SPDR Fund', type: 'fund', prefix: 'AMEX' },
    { ticker: 'XLRE', description: 'Real Estate Select Sector SPDR Fund', type: 'fund', prefix: 'AMEX' },
    { ticker: 'XLC', description: 'Communication Services Select SPDR', type: 'fund', prefix: 'AMEX' },
    { ticker: 'TLT', description: 'iShares 20+ Year Treasury Bond ETF', type: 'fund', prefix: 'NASDAQ' },
    { ticker: 'GLD', description: 'SPDR Gold Shares ETF', type: 'fund', prefix: 'AMEX' },
    { ticker: 'SLV', description: 'iShares Silver Trust ETF', type: 'fund', prefix: 'AMEX' },
    // Benchmark US Indices
    { ticker: 'SPX', description: 'S&P 500 Index', type: 'index', prefix: 'CBOE' },
    { ticker: 'NDX', description: 'Nasdaq 100 Index', type: 'index', prefix: 'NASDAQ' },
    { ticker: 'DJI', description: 'Dow Jones Industrial Average', type: 'index', prefix: 'CBOE' },
    { ticker: 'RUT', description: 'Russell 2000 Index', type: 'index', prefix: 'CBOE' },
    { ticker: 'VIX', description: 'CBOE Volatility Index', type: 'index', prefix: 'CBOE' },
];

export interface StocksProviderOptions {
    /** Base API path serving `/market/...` (default `/api` when running under Vite/backend). */
    apiBase?: string;
    /** Custom fetch implementation (useful in tests). */
    fetcher?: typeof fetch;
    /** Optional WebSocket URL override (defaults to Yahoo live streamer). Set `null` to disable WS. */
    wsUrl?: string | null;
    /** Optional Gemini API key override (defaults to saved `vela-gemini-api-key-v1` browser key). */
    geminiApiKey?: string;
    /** Custom Gemini generator hook (useful in tests). */
    generateGemini?: GeminiTextGenerator;
}

const STOCK_TIMEFRAMES = ['1', '3', '5', '15', '30', '60', '240', 'D', 'W', 'M'];
const DEFAULT_YAHOO_WS_URL = 'wss://streamer.finance.yahoo.com/';
const BAR_CACHE_TTL_MS = 15_000;

function normalizeStockTf(raw: string): string {
    const clean = raw.trim();
    if (clean === 'M' || clean === '1M') return 'M';
    if (clean.endsWith('m')) return clean.slice(0, -1);
    const u = clean.toUpperCase();
    if (u === '1D' || u === 'D') return 'D';
    if (u === '1W' || u === 'W') return 'W';
    if (u === '1H' || u === '60M') return '60';
    if (u === '2H') return '120';
    if (u === '3H') return '180';
    if (u === '4H') return '240';
    return u || 'D';
}

/** Build HTTP headers forwarding optional Gloom Cloud endpoint/token settings. */
export function cloudForwardHeaders(): Record<string, string> {
    const cfg = readCloudConnectionConfig();
    if (!cfg) return {};
    return {
        'x-gloom-url': cfg.url,
        ...(cfg.token ? { 'x-gloom-token': cfg.token } : {}),
    };
}

interface StockWsTick {
    id: string;
    price: number;
    timeMs: number;
    lastSize: number;
}

function yahooStreamSymbol(ticker: string): string {
    switch (ticker.toUpperCase()) {
        case 'SPX':
            return '^GSPC';
        case 'NDX':
            return '^NDX';
        case 'DJI':
            return '^DJI';
        case 'RUT':
            return '^RUT';
        case 'VIX':
            return '^VIX';
        default:
            return ticker.toUpperCase();
    }
}

function normalizeBarBucketMs(timeMs: number, rawTf: string): number {
    const timeframe = normalizeStockTf(rawTf);
    const tfMin: Record<string, number> = {
        '1': 1,
        '2': 2,
        '3': 3,
        '5': 5,
        '10': 10,
        '15': 15,
        '30': 30,
        '60': 60,
        '120': 120,
        '180': 180,
        '240': 240,
    };
    const mins = tfMin[timeframe];
    if (mins) {
        const ms = mins * 60_000;
        return Math.floor(timeMs / ms) * ms;
    }
    const d = new Date(timeMs);
    if (timeframe === 'W') {
        const day = d.getUTCDay();
        const diff = (day + 6) % 7;
        return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - diff);
    }
    if (timeframe === 'M') {
        return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1);
    }
    return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}

/** Decode Yahoo Finance PricingData base64 protobuf payload without external runtime dependencies. */
export function decodeYahooPricingData(b64: string): StockWsTick | null {
    try {
        if (typeof atob !== 'function') return null;
        const bin = atob(b64.trim());
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
        const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

        let pos = 0;
        const readVarint = (): bigint => {
            let val = 0n;
            let shift = 0n;
            while (pos < bytes.length) {
                const byte = bytes[pos++]!;
                val |= BigInt(byte & 0x7f) << shift;
                if ((byte & 0x80) === 0) break;
                shift += 7n;
            }
            return val;
        };
        const zigzag = (v: bigint): number => Number((v >> 1n) ^ -(v & 1n));

        let id = '';
        let price = 0;
        let timeMs = 0;
        let lastSize = 0;

        while (pos < bytes.length) {
            const tag = Number(readVarint());
            const field = tag >>> 3;
            const wire = tag & 7;
            if (wire === 0) {
                const v = readVarint();
                if (field === 3) timeMs = zigzag(v);
                else if (field === 27) lastSize = Math.max(0, zigzag(v));
            } else if (wire === 1) {
                if (pos + 8 > bytes.length) break;
                pos += 8;
            } else if (wire === 2) {
                const len = Number(readVarint());
                if (len < 0 || pos + len > bytes.length) break;
                const slice = bytes.subarray(pos, pos + len);
                pos += len;
                if (field === 1) {
                    id = typeof TextDecoder !== 'undefined'
                        ? new TextDecoder().decode(slice)
                        : String.fromCharCode(...slice);
                }
            } else if (wire === 5) {
                if (pos + 4 > bytes.length) break;
                const f32 = view.getFloat32(pos, true);
                pos += 4;
                if (field === 2) price = f32;
            } else {
                break;
            }
        }
        if (!id || !Number.isFinite(price) || price <= 0) return null;
        return {
            id: id.toUpperCase(),
            price,
            timeMs: timeMs > 1_000_000_000_000 ? timeMs : timeMs > 1_000_000_000 ? timeMs * 1000 : Date.now(),
            lastSize,
        };
    } catch {
        return null;
    }
}

/**
 * US Stocks, ETFs, and Indices data provider backed by free public APIs (`/api/market/stocks/*`
 * via SEC EDGAR + Yahoo Finance) plus live WebSocket ticks (`wss://streamer.finance.yahoo.com/`).
 */
export class StocksProvider implements DataProvider {
    private readonly apiBase: string;
    private readonly fetcher: typeof fetch | null;
    private readonly wsUrl: string | null;
    private readonly geminiApiKey?: string;
    private readonly generateGemini?: GeminiTextGenerator;
    private universePromise: Promise<SymbolDescriptor[]> | null = null;
    private readonly lastBars = new Map<string, OHLCV>();
    private readonly barCache = new Map<string, { expiresAt: number; bars: OHLCV[] }>();
    private readonly inFlightBars = new Map<string, Promise<OHLCV[]>>();
    private readonly listeners = new Map<string, Set<(tick: StockWsTick) => void>>();
    private ws: WebSocket | null = null;
    private wsReconnectTimer: ReturnType<typeof setTimeout> | null = null;

    constructor(opts: StocksProviderOptions = {}) {
        this.apiBase = (opts.apiBase ?? '/api').replace(/\/+$/, '');
        this.fetcher = opts.fetcher ?? (typeof fetch === 'function' ? fetch.bind(globalThis) : null);
        this.wsUrl = opts.wsUrl === undefined ? DEFAULT_YAHOO_WS_URL : opts.wsUrl;
        this.geminiApiKey = opts.geminiApiKey;
        this.generateGemini = opts.generateGemini;
    }

    private resolveGeminiKey(): string {
        return (this.geminiApiKey ?? readGeminiKeyForMarket()).trim();
    }

    /** Stock and ETF corporate logos resolved through our CORS-clean market proxy (indices keep monogram badges). */
    resolveSymbolIcon(symbol: SymbolDescriptor): string | undefined {
        if ((symbol.type ?? '').toLowerCase() === 'index') return undefined;
        const raw = symbol.ticker.includes(':') ? symbol.ticker.slice(symbol.ticker.indexOf(':') + 1) : symbol.ticker;
        const clean = raw.trim().toUpperCase().replace(/\.(US|N|O|A)$/i, '');
        if (!clean || /^(\^|SPX|NDX|DJI|RUT|VIX)$/.test(clean)) return undefined;
        if (typeof window !== 'undefined' && (window.location.protocol === 'http:' || window.location.protocol === 'https:')) {
            return `${this.apiBase}/market/stocks/logo?ticker=${encodeURIComponent(clean)}`;
        }
        return `https://financialmodelingprep.com/image-stock/${encodeURIComponent(clean)}.png`;
    }

    info(): ProviderInfo {
        return {
            name: 'stocks',
            displayName: 'US Equities',
            supportedTimeframes: STOCK_TIMEFRAMES,
            capabilities: {
                enumerate: true,
                stream: true,
                symbolInfo: true,
            },
        };
    }

    async listSymbols(): Promise<SymbolDescriptor[]> {
        if (!this.universePromise) {
            this.universePromise = this.loadUniverse();
        }
        return await this.universePromise;
    }

    private async loadUniverse(): Promise<SymbolDescriptor[]> {
        const merged = new Map<string, SymbolDescriptor>();
        for (const item of CURATED_US_EQUITIES) merged.set(item.ticker, { ...item });
        if (!this.fetcher || typeof window === 'undefined' || window.location.protocol === 'about:') {
            return [...merged.values()];
        }
        try {
            const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
            const timer = ctrl ? setTimeout(() => ctrl.abort(), 5_000) : null;
            try {
                const res = await this.fetcher(`${this.apiBase}/market/stocks/universe`, {
                    headers: { Accept: 'application/json', ...cloudForwardHeaders() },
                    ...(ctrl ? { signal: ctrl.signal } : {}),
                });
                if (!res.ok) return [...merged.values()];
                const body = (await res.json()) as {
                    stocks?: Array<{ ticker?: string; description?: string; exchange?: string }>;
                };
                for (const row of body.stocks ?? []) {
                    const ticker = String(row.ticker ?? '').trim().toUpperCase();
                    if (!ticker || merged.has(ticker)) continue;
                    merged.set(ticker, {
                        ticker,
                        description: String(row.description ?? ticker).trim() || ticker,
                        type: 'stock',
                        prefix: String(row.exchange || 'NASDAQ').trim().toUpperCase(),
                    });
                }
            } finally {
                if (timer) clearTimeout(timer);
            }
        } catch {
            /* keep curated liquid stocks when offline or static */
        }
        return [...merged.values()];
    }

    async getBars(symbol: string, timeframe: string, range: BarRange = {}): Promise<OHLCV[]> {
        if (!this.fetcher && !this.resolveGeminiKey()) return [];
        const ticker = symbol.includes(':') ? symbol.slice(symbol.indexOf(':') + 1).toUpperCase() : symbol.toUpperCase();
        const tf = normalizeStockTf(timeframe);
        const limit = Math.min(5000, Math.max(2, range.limit ?? 500));
        const hasWindow = range.from != null || range.to != null;
        const cacheKey = `${ticker}:${tf}:${limit}:${range.from ?? ''}:${range.to ?? ''}`;

        if (!hasWindow) {
            const cached = this.barCache.get(cacheKey);
            if (cached && cached.expiresAt > Date.now()) {
                const last = cached.bars[cached.bars.length - 1];
                if (last) this.lastBars.set(`${ticker}:${tf}`, { ...last });
                return cached.bars.map((b) => ({ ...b }));
            }
        }

        const existing = this.inFlightBars.get(cacheKey);
        if (existing) return await existing;

        const work = (async (): Promise<OHLCV[]> => {
            let bars: OHLCV[] = [];
            const aiKey = this.resolveGeminiKey();
            if (aiKey && !hasWindow) {
                try {
                    const aiBars = await fetchGeminiStockBars({
                        ticker,
                        timeframe: tf,
                        limit,
                        apiKey: aiKey,
                        fetcher: this.fetcher ?? undefined,
                        generate: this.generateGemini,
                    });
                    if (aiBars.length > 0) bars = aiBars;
                } catch {
                    /* fall through to proxy endpoint when AI request fails */
                }
            }

            if (bars.length === 0 && this.fetcher) {
                const params = new URLSearchParams({
                    ticker,
                    tf,
                    limit: String(limit),
                });
                if (range.from != null) params.set('from', String(Math.floor(range.from)));
                if (range.to != null) params.set('to', String(Math.floor(range.to)));

                const res = await this.fetcher(`${this.apiBase}/market/stocks/bars?${params.toString()}`, {
                    headers: { Accept: 'application/json', ...cloudForwardHeaders() },
                });
                if (!res.ok) throw new Error(`Stocks bar load failed (${res.status}) for ${ticker}`);
                const data = (await res.json()) as { bars?: OHLCV[] };
                const byTime = new Map<number, OHLCV>();
                for (const b of Array.isArray(data.bars) ? data.bars : []) {
                    if (typeof b?.time === 'number' && Number.isFinite(b.close)) byTime.set(b.time, b);
                }
                bars = [...byTime.values()].sort((a, b) => a.time - b.time);
            }

            if (range.from != null) bars = bars.filter((b) => b.time >= range.from!);
            if (range.to != null) bars = bars.filter((b) => b.time <= range.to!);
            if (bars.length > limit) bars = bars.slice(-limit);

            const last = bars[bars.length - 1];
            if (last) this.lastBars.set(`${ticker}:${tf}`, { ...last });
            if (!hasWindow && bars.length > 0) {
                this.barCache.set(cacheKey, { expiresAt: Date.now() + BAR_CACHE_TTL_MS, bars });
            }
            return bars;
        })();

        this.inFlightBars.set(cacheKey, work);
        try {
            return await work;
        } finally {
            this.inFlightBars.delete(cacheKey);
        }
    }

    subscribe(symbol: string, timeframe: string, onBar: (bar: OHLCV) => void): Unsubscribe {
        const ticker = symbol.includes(':') ? symbol.slice(symbol.indexOf(':') + 1).toUpperCase() : symbol.toUpperCase();
        const tf = normalizeStockTf(timeframe);
        const ySym = yahooStreamSymbol(ticker);
        const cacheKey = `${ticker}:${tf}`;
        let active = true;

        const onWsTick = (tick: StockWsTick): void => {
            if (!active) return;
            const bucket = normalizeBarBucketMs(tick.timeMs, timeframe);
            const prev = this.lastBars.get(cacheKey);
            let nextBar: OHLCV;
            if (!prev || bucket > prev.time) {
                nextBar = {
                    time: bucket,
                    open: tick.price,
                    high: tick.price,
                    low: tick.price,
                    close: tick.price,
                    volume: tick.lastSize,
                };
            } else {
                nextBar = {
                    time: prev.time,
                    open: prev.open,
                    high: Math.max(prev.high, tick.price),
                    low: Math.min(prev.low, tick.price),
                    close: tick.price,
                    volume: (prev.volume ?? 0) + tick.lastSize,
                };
            }
            this.lastBars.set(cacheKey, nextBar);
            onBar(nextBar);
        };

        let set = this.listeners.get(ySym);
        if (!set) {
            set = new Set();
            this.listeners.set(ySym, set);
        }
        set.add(onWsTick);
        this.ensureWs();
        this.sendWsSubscribe();

        // Continuous Gemini 1-hour AI updater when Gemini key is present; otherwise 30s REST fallback.
        const aiKey = this.resolveGeminiKey();
        const paceMs = readMarketAiPaceMs();
        const pollIntervalMs = aiKey ? (paceMs > 0 ? paceMs : 0) : 30_000;
        const poll = async (): Promise<void> => {
            if (!active) return;
            try {
                if (aiKey) {
                    const aiBars = await fetchGeminiStockBars({
                        ticker,
                        timeframe: tf,
                        limit: 80,
                        apiKey: aiKey,
                        fetcher: this.fetcher ?? undefined,
                        generate: this.generateGemini,
                        force: true,
                    });
                    const last = aiBars[aiBars.length - 1];
                    if (active && last) {
                        this.lastBars.set(cacheKey, { ...last });
                        onBar(last);
                        return;
                    }
                }
                const bars = await this.getBars(symbol, timeframe, { limit: 2 });
                const last = bars[bars.length - 1];
                if (active && last) onBar(last);
            } catch {
                /* keep polling next cycle */
            }
        };
        const timer = pollIntervalMs > 0 ? setInterval(() => void poll(), pollIntervalMs) : null;

        return () => {
            active = false;
            if (timer) clearInterval(timer);
            const curr = this.listeners.get(ySym);
            if (curr) {
                curr.delete(onWsTick);
                if (curr.size === 0) this.listeners.delete(ySym);
            }
            if (this.listeners.size === 0) {
                this.closeWs();
            } else {
                this.sendWsSubscribe();
            }
        };
    }

    private ensureWs(): void {
        if (!this.wsUrl || this.ws || typeof WebSocket === 'undefined') return;
        if (typeof window !== 'undefined' && window.location.protocol === 'about:') return;
        try {
            const ws = new WebSocket(this.wsUrl);
            this.ws = ws;
            ws.addEventListener('open', () => {
                this.sendWsSubscribe();
            });
            ws.addEventListener('message', (ev) => {
                if (typeof ev.data !== 'string') return;
                const tick = decodeYahooPricingData(ev.data);
                if (!tick) return;
                const subs = this.listeners.get(tick.id);
                if (!subs) return;
                for (const fn of subs) fn(tick);
            });
            const cleanup = (): void => {
                if (this.ws === ws) this.ws = null;
                if (this.listeners.size > 0 && !this.wsReconnectTimer) {
                    this.wsReconnectTimer = setTimeout(() => {
                        this.wsReconnectTimer = null;
                        this.ensureWs();
                    }, 5_000);
                }
            };
            ws.addEventListener('close', cleanup);
            ws.addEventListener('error', cleanup);
        } catch {
            this.ws = null;
        }
    }

    private sendWsSubscribe(): void {
        if (!this.ws || this.ws.readyState !== 1) return;
        const symbols = [...this.listeners.keys()];
        if (symbols.length === 0) return;
        try {
            this.ws.send(JSON.stringify({ subscribe: symbols }));
        } catch {
            /* ignore send errors during socket teardown */
        }
    }

    private closeWs(): void {
        if (this.wsReconnectTimer) {
            clearTimeout(this.wsReconnectTimer);
            this.wsReconnectTimer = null;
        }
        if (this.ws) {
            try {
                this.ws.close();
            } catch {
                /* ignore close errors */
            }
            this.ws = null;
        }
    }

    async getSymbolInfo(symbol: string): Promise<SymbolInfo | undefined> {
        const ticker = symbol.includes(':') ? symbol.slice(symbol.indexOf(':') + 1).toUpperCase() : symbol.toUpperCase();
        const hit = CURATED_US_EQUITIES.find((s) => s.ticker === ticker);
        return {
            ticker,
            description: hit?.description ?? ticker,
            type: hit?.type ?? 'stock',
            exchange: hit?.prefix ?? 'NASDAQ',
            timezone: 'America/New_York',
            pricescale: 100,
            minmov: 1,
            session: '0930-1600',
            hasIntraday: true,
        };
    }
}
