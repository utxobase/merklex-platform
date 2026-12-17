const SEC_UA = process.env.SEC_USER_AGENT?.trim() || 'MerklexTerminal/1.0 (market-data@merklex.dev)';
const SEC_LOOKUP_URL = 'https://www.sec.gov/files/company_tickers_exchange.json';
const SEC_SUBMISSIONS_URL = 'https://data.sec.gov/submissions';
const SEC_FACTS_URL = 'https://data.sec.gov/api/xbrl/companyfacts';

const YAHOO_UA = 'Mozilla/5.0';
const CHROME_UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const NASDAQ_HEADERS: Record<string, string> = {
    'User-Agent': CHROME_UA,
    Accept: 'application/json, text/plain, */*',
    Origin: 'https://www.nasdaq.com',
    Referer: 'https://www.nasdaq.com/',
};

export interface StockUniverseItem {
    ticker: string;
    description: string;
    exchange: string;
    cik: string;
}

export interface MarketBar {
    time: number;
    open: number;
    high: number;
    low: number;
    close: number;
    volume: number;
}

export interface SecFilingEntry {
    form: string;
    filingDate: string;
    reportDate: string;
    accessionNumber: string;
    primaryDocument: string;
    description: string;
    url: string;
}

export interface FinancialPeriodRow {
    period: string;
    periodEnd?: string;
    filed: string;
    revenue?: number;
    grossProfit?: number;
    operatingIncome?: number;
    netIncome?: number;
    eps?: number;
    operatingCashFlow?: number;
    capex?: number;
    freeCashFlow?: number;
    totalAssets?: number;
    totalDebt?: number;
    totalEquity?: number;
    cash?: number;
    shares?: number;
    buybacks?: number;
}

export interface MarketServiceDeps {
    fetcher?: typeof fetch;
    cloudApiUrl?: string;
    cloudApiToken?: string;
}

interface CacheEntry<T> {
    expiresAt: number;
    value: T;
}

const UNIVERSE_TTL_MS = 12 * 60 * 60_000;
const SEC_DETAIL_TTL_MS = 30 * 60_000;
const QUOTE_TTL_MS = 30_000;
const RESEARCH_TTL_MS = 5 * 60_000;
const MACRO_TTL_MS = 15 * 60_000;
const CRUMB_TTL_MS = 25 * 60_000;

export interface MarketHttpResult {
    status: number;
    body: unknown;
    rawBody?: Uint8Array;
    contentType?: string;
}

/**
 * Node-native, zero-dependency market data service aggregating free public APIs:
 * - SEC EDGAR (company universe, 10-K/10-Q XBRL facts, 10-K/10-Q/8-K/Form 4 filings)
 * - Yahoo Finance (OHLCV bars, quotes, crumb-authed options & quoteSummary, news)
 * - Nasdaq Public API (live screener, EPS forecasts/surprises, institutional holdings, insiders, short interest, econ/earnings calendars)
 * - US Treasury & FRED CSV (yield curve, Fed Funds, SOFR, 2Y/10Y, CPI, unemployment)
 * - CFTC Socrata API (Commitments of Traders Futures)
 * - ApeWisdom (WallStreetBets / social retail attention)
 */
export function createMarketService(deps: MarketServiceDeps = {}) {
    const doFetch = deps.fetcher ?? fetch;
    const cache = new Map<string, CacheEntry<unknown>>();
    let yahooAuth: { cookie: string; crumb: string; expiresAt: number } | null = null;

    const cached = async <T>(key: string, ttlMs: number, loader: () => Promise<T>): Promise<T> => {
        const hit = cache.get(key);
        if (hit && hit.expiresAt > Date.now()) return hit.value as T;
        const val = await loader();
        cache.set(key, { expiresAt: Date.now() + ttlMs, value: val });
        return val;
    };

    const fetchText = async (url: string, init?: RequestInit): Promise<string> => {
        const res = await doFetch(url, {
            ...init,
            signal: AbortSignal.timeout(12_000),
            headers: {
                Accept: 'application/json, text/plain, */*',
                ...(url.includes('sec.gov')
                    ? { 'User-Agent': SEC_UA }
                    : url.includes('api.nasdaq.com')
                      ? NASDAQ_HEADERS
                      : { 'User-Agent': YAHOO_UA }),
                ...(init?.headers ?? {}),
            },
        });
        if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
        return await res.text();
    };

    const fetchJson = async (url: string, init?: RequestInit): Promise<unknown> => {
        const txt = await fetchText(url, init);
        return JSON.parse(txt) as unknown;
    };

    const getYahooAuth = async (): Promise<{ cookie: string; crumb: string } | null> => {
        if (yahooAuth && yahooAuth.expiresAt > Date.now()) return { cookie: yahooAuth.cookie, crumb: yahooAuth.crumb };
        try {
            const r0 = await doFetch('https://fc.yahoo.com', {
                redirect: 'manual',
                signal: AbortSignal.timeout(6_000),
                headers: { 'User-Agent': YAHOO_UA },
            });
            const hdrs = r0.headers as Headers & { getSetCookie?: () => string[] };
            const cookies = typeof hdrs.getSetCookie === 'function'
                ? hdrs.getSetCookie()
                : hdrs.get('set-cookie')
                  ? [hdrs.get('set-cookie')!]
                  : [];
            const cookie = cookies.map((c) => c.split(';')[0]).filter(Boolean).join('; ');
            if (!cookie) return null;
            const rCrumb = await doFetch('https://query1.finance.yahoo.com/v1/test/getcrumb', {
                signal: AbortSignal.timeout(6_000),
                headers: { 'User-Agent': YAHOO_UA, Cookie: cookie },
            });
            if (!rCrumb.ok) return null;
            const crumb = (await rCrumb.text()).trim();
            if (!crumb || crumb.startsWith('{') || crumb.includes('<')) return null;
            yahooAuth = { cookie, crumb, expiresAt: Date.now() + CRUMB_TTL_MS };
            return { cookie, crumb };
        } catch {
            return null;
        }
    };

    const fetchYahooAuthedJson = async (pathWithoutCrumb: string): Promise<unknown | null> => {
        const sep = pathWithoutCrumb.includes('?') ? '&' : '?';
        const auth = await getYahooAuth();
        if (auth) {
            try {
                return await fetchJson(`${pathWithoutCrumb}${sep}crumb=${encodeURIComponent(auth.crumb)}`, {
                    headers: { 'User-Agent': YAHOO_UA, Cookie: auth.cookie },
                });
            } catch {
                yahooAuth = null;
            }
        }
        try {
            return await fetchJson(pathWithoutCrumb);
        } catch {
            return null;
        }
    };

    const getUniverse = (): Promise<StockUniverseItem[]> =>
        cached('sec:universe', UNIVERSE_TTL_MS, async () => {
            const payload = (await fetchJson(SEC_LOOKUP_URL)) as {
                fields?: string[];
                data?: Array<[number | string, string, string, string]>;
            };
            const rows = Array.isArray(payload.data) ? payload.data : [];
            const byTicker = new Map<string, StockUniverseItem>();
            for (const row of rows) {
                const cikRaw = String(row[0] ?? '').trim();
                const name = String(row[1] ?? '').trim();
                const ticker = String(row[2] ?? '').trim().toUpperCase();
                const exchange = normalizeExchange(String(row[3] ?? ''));
                if (!ticker || !cikRaw || byTicker.has(ticker)) continue;
                byTicker.set(ticker, {
                    ticker,
                    description: name || ticker,
                    exchange,
                    cik: cikRaw.padStart(10, '0'),
                });
            }
            return [...byTicker.values()];
        });

    const resolveCik = async (rawTicker: string): Promise<StockUniverseItem | null> => {
        const clean = stripVenuePrefix(rawTicker);
        try {
            const list = await getUniverse();
            return list.find((s) => s.ticker === clean) ?? null;
        } catch {
            return null;
        }
    };

    const cloudRequest = async (
        reqHeaders: Record<string, string | string[] | undefined>,
        path: string,
    ): Promise<unknown | null> => {
        const base =
            firstHeader(reqHeaders['x-gloom-url']) ||
            deps.cloudApiUrl ||
            process.env.GLOOMBERB_API_URL?.trim() ||
            process.env.CLOUD_MARKET_URL?.trim();
        const token =
            firstHeader(reqHeaders['x-gloom-token']) ||
            deps.cloudApiToken ||
            process.env.GLOOMBERB_API_TOKEN?.trim() ||
            process.env.CLOUD_MARKET_TOKEN?.trim();
        if (!base) return null;
        try {
            const url = `${base.replace(/\/+$/, '')}${path.startsWith('/') ? path : `/${path}`}`;
            return await fetchJson(url, token ? { headers: { Authorization: `Bearer ${token}` } } : undefined);
        } catch {
            return null;
        }
    };

    const getUniverseResponse = async (): Promise<MarketHttpResult> => {
        try {
            const stocks = await getUniverse();
            return { status: 200, body: { stocks } };
        } catch (err) {
            return { status: 502, body: { error: err instanceof Error ? err.message : 'Failed to load stock universe' } };
        }
    };

    const getLogoResponse = async (tickerRaw: string): Promise<MarketHttpResult> => {
        const ticker = stripVenuePrefix(tickerRaw || '');
        if (!ticker) return { status: 404, body: { error: 'Missing ticker' } };
        const clean = ticker.replace(/\.(US|N|O|A)$/i, '');
        const candidates = [
            `https://financialmodelingprep.com/image-stock/${encodeURIComponent(clean)}.png`,
            `https://assets.parqet.com/logos/symbol/${encodeURIComponent(clean)}?format=png`,
        ];
        const hit = await cached(`logo:${clean}`, UNIVERSE_TTL_MS, async () => {
            for (const url of candidates) {
                try {
                    const res = await doFetch(url, {
                        signal: AbortSignal.timeout(6_000),
                        headers: { 'User-Agent': YAHOO_UA, Accept: 'image/png,image/svg+xml,image/*;q=0.8' },
                    });
                    if (!res.ok) continue;
                    const ct = res.headers.get('content-type') ?? '';
                    if (!ct.startsWith('image/')) continue;
                    const buf = new Uint8Array(await res.arrayBuffer());
                    if (buf.byteLength < 120) continue;
                    return { contentType: ct.split(';')[0]!.trim(), bytes: buf };
                } catch {
                    /* try next CDN */
                }
            }
            return null;
        });
        if (!hit) return { status: 404, body: { error: 'Logo not found' } };
        return { status: 200, body: null, contentType: hit.contentType, rawBody: hit.bytes };
    };

    const fetchBarsWithFallback = async (
        ticker: string,
        tf: string,
        limit: number,
        fromMs?: number,
        toMs?: number,
    ): Promise<{ bars: MarketBar[]; meta: Record<string, unknown>; source: string }> => {
        try {
            const yh = await fetchYahooBars(fetchJson, ticker, tf, limit, fromMs, toMs, fetchYahooAuthedJson);
            if (yh.bars.length > 0) return { ...yh, source: 'yahoo' };
        } catch {
            /* fall back to Nasdaq intraday chart / historical */
        }
        const nq = await fetchNasdaqBars(fetchJson, ticker, tf, limit, fromMs, toMs);
        if (nq.bars.length > 0) return { ...nq, source: 'nasdaq' };
        throw new Error(`No live historical bars available for ${ticker}`);
    };

    const fetchQuoteWithFallback = async (ticker: string): Promise<Record<string, unknown>> => {
        const assetClass = nasdaqAssetClass(ticker);
        const nqSym = ticker.replace(/-/g, '.');
        const [yhRes, nqRes] = await Promise.all([
            fetchYahooQuote(fetchJson, ticker, fetchYahooAuthedJson).catch(() => null),
            fetchNasdaqJson(fetchJson, `https://api.nasdaq.com/api/quote/${encodeURIComponent(nqSym)}/info?assetclass=${assetClass}`),
        ]);
        const primary = (nqRes as { data?: { primaryData?: { lastSalePrice?: string; netChange?: string; percentageChange?: string; volume?: string }; exchange?: string } } | null)?.data;
        const nqPrice = parseMoneyNum(primary?.primaryData?.lastSalePrice);
        const yhPrice = typeof yhRes?.price === 'number' && Number.isFinite(yhRes.price) && yhRes.price > 0 ? yhRes.price : null;
        // Prefer live Yahoo regular/extended market price so stale end-of-day closes never override live spot
        if (yhPrice != null) {
            return {
                ...yhRes,
                ticker,
                price: yhPrice,
                volume: (typeof yhRes?.volume === 'number' && yhRes.volume > 0 ? yhRes.volume : parseMoneyNum(primary?.primaryData?.volume)) ?? 0,
                exchange: primary?.exchange ?? yhRes?.exchange ?? 'NASDAQ',
            };
        }
        if (nqPrice && nqPrice > 0) {
            const change = parseMoneyNum(primary?.primaryData?.netChange) ?? 0;
            const changePct = parsePctNum(primary?.primaryData?.percentageChange) ?? 0;
            return {
                ticker,
                price: nqPrice,
                prevClose: nqPrice - change,
                change,
                changePct,
                volume: parseMoneyNum(primary?.primaryData?.volume) ?? 0,
                currency: 'USD',
                exchange: primary?.exchange ?? 'NASDAQ',
                timezone: 'America/New_York',
            };
        }
        throw new Error(`No live quote available for ${ticker}`);
    };

    const getSectorAndIndexSnapshots = () =>
        cached('free:sectors-indices:v1', RESEARCH_TTL_MS, async () => {
            const etfs = ['XLK', 'XLF', 'XLE', 'XLV', 'XLY', 'XLI', 'XLP', 'XLB', 'XLU', 'XLRE', 'XLC'];
            const indices = ['SPY', 'QQQ', 'IWM', 'DIA', 'SPX', 'NDX', 'VIX'];
            const ySyms = [...etfs, ...indices].map((s) => yahooSymbol(s));
            const batch = await fetchYahooAuthedJson(
                `https://query2.finance.yahoo.com/v7/finance/quote?symbols=${encodeURIComponent(ySyms.join(','))}`,
            ) as { quoteResponse?: { result?: Array<{ symbol?: string; regularMarketPrice?: number; regularMarketChangePercent?: number }> } } | null;

            const bySym = new Map<string, { price?: number; changePct?: number }>();
            for (const q of batch?.quoteResponse?.result ?? []) {
                const sym = String(q.symbol ?? '').toUpperCase();
                if (!sym) continue;
                bySym.set(sym, { price: q.regularMarketPrice, changePct: q.regularMarketChangePercent });
            }

            // Fill any missing via Nasdaq ETF/index info if Yahoo batch failed
            const fillMissing = async (list: readonly string[]) =>
                Promise.all(
                    list.map(async (sym) => {
                        const hit = bySym.get(yahooSymbol(sym)) ?? bySym.get(sym);
                        if (hit?.price) return { ticker: sym, price: hit.price, changePct: hit.changePct };
                        try {
                            const nq = await fetchNasdaqJson(
                                fetchJson,
                                `https://api.nasdaq.com/api/quote/${encodeURIComponent(sym)}/info?assetclass=${etfs.includes(sym) || ['SPY', 'QQQ', 'IWM', 'DIA'].includes(sym) ? 'etf' : 'index'}`,
                            );
                            const pd = (nq as { data?: { primaryData?: { lastSalePrice?: string; percentageChange?: string } } } | null)?.data?.primaryData;
                            const price = parseMoneyNum(pd?.lastSalePrice);
                            if (price) return { ticker: sym, price, changePct: parsePctNum(pd?.percentageChange) };
                        } catch {
                            /* skip */
                        }
                        return etfs.includes(sym) ? { ticker: sym } : null;
                    }),
                );

            const [sectorRows, indexRows] = await Promise.all([fillMissing(etfs), fillMissing(indices)]);
            return {
                sectors: sectorRows.filter(Boolean) as Array<{ ticker: string; price?: number; changePct?: number }>,
                indices: indexRows.filter(Boolean) as Array<{ ticker: string; price?: number; changePct?: number }>,
            };
        });

    const getBarsResponse = async (
        tickerRaw: string,
        tf: string,
        limitRaw: unknown,
        reqHeaders: Record<string, string | string[] | undefined> = {},
        fromRaw?: unknown,
        toRaw?: unknown,
    ): Promise<MarketHttpResult> => {
        const ticker = stripVenuePrefix(tickerRaw || 'AAPL');
        const limit = Math.min(5000, Math.max(10, Number(limitRaw ?? 500) || 500));
        const fromMs = Number.isFinite(Number(fromRaw)) && Number(fromRaw) > 0 ? Number(fromRaw) : undefined;
        const toMs = Number.isFinite(Number(toRaw)) && Number(toRaw) > 0 ? Number(toRaw) : undefined;
        try {
            const cloud = await cloudRequest(
                reqHeaders,
                `/cloud/history/${encodeURIComponent(ticker)}?tf=${encodeURIComponent(tf || 'D')}&limit=${limit}`,
            );
            if (cloud && Array.isArray((cloud as { bars?: unknown }).bars)) {
                return { status: 200, body: { ticker, bars: (cloud as { bars: MarketBar[] }).bars, source: 'cloud' } };
            }
            const cacheKey = `yh:chart:${ticker}:${tf || 'D'}:${fromMs ?? 'r'}:${toMs ?? 'n'}`;
            const chartData = await cached(cacheKey, QUOTE_TTL_MS, () =>
                fetchBarsWithFallback(ticker, tf || 'D', limit, fromMs, toMs),
            );
            return { status: 200, body: { ticker, bars: chartData.bars, meta: chartData.meta, source: chartData.source } };
        } catch (err) {
            return { status: 502, body: { error: err instanceof Error ? err.message : 'Failed to fetch stock bars' } };
        }
    };

    const getQuoteResponse = async (tickerRaw: string): Promise<MarketHttpResult> => {
        const ticker = stripVenuePrefix(tickerRaw || 'AAPL');
        try {
            const quote = await cached(`yh:quote:${ticker}`, QUOTE_TTL_MS, async () => {
                const base = await fetchQuoteWithFallback(ticker);
                const nq = await fetchNasdaqJson(fetchJson, `https://api.nasdaq.com/api/quote/${encodeURIComponent(ticker)}/summary?assetclass=stocks`);
                const sd = ((nq as { data?: { summaryData?: Record<string, { value?: string }> } } | null)?.data?.summaryData) ?? {};
                return {
                    ...base,
                    marketCap: sd.MarketCap?.value,
                    peRatio: sd.PERatio?.value,
                    forwardPe: sd.ForwardPE1Yr?.value,
                    sector: sd.Sector?.value,
                    industry: sd.Industry?.value,
                    oneYrTarget: sd.OneYrTarget?.value,
                    dividendYield: sd.Yield?.value,
                };
            });
            return { status: 200, body: quote };
        } catch (err) {
            return { status: 502, body: { error: err instanceof Error ? err.message : 'Failed to fetch quote' } };
        }
    };

    const getFilingsResponse = async (tickerRaw: string): Promise<MarketHttpResult> => {
        const ticker = stripVenuePrefix(tickerRaw || 'AAPL');
        try {
            const entry = await resolveCik(ticker);
            if (!entry) {
                return { status: 200, body: { ticker, cik: null, name: ticker, filings: [], insiders: [] } };
            }
            const payload = await cached(`sec:sub:${entry.cik}`, SEC_DETAIL_TTL_MS, async () => {
                const sub = (await fetchJson(`${SEC_SUBMISSIONS_URL}/CIK${entry.cik}.json`)) as {
                    name?: string;
                    filings?: {
                        recent?: {
                            form?: string[];
                            filingDate?: string[];
                            reportDate?: string[];
                            accessionNumber?: string[];
                            primaryDocument?: string[];
                            primaryDocDescription?: string[];
                        };
                    };
                };
                const recent = sub.filings?.recent;
                const forms = recent?.form ?? [];
                const dates = recent?.filingDate ?? [];
                const reports = recent?.reportDate ?? [];
                const accs = recent?.accessionNumber ?? [];
                const docs = recent?.primaryDocument ?? [];
                const descs = recent?.primaryDocDescription ?? [];
                const cikNum = String(Number(entry.cik));
                const filings: SecFilingEntry[] = [];
                const insiders: SecFilingEntry[] = [];

                for (let i = 0; i < forms.length && filings.length < 40; i += 1) {
                    const form = String(forms[i] ?? '').trim();
                    const acc = String(accs[i] ?? '').trim();
                    const doc = String(docs[i] ?? '').trim();
                    const accNoDash = acc.replace(/-/g, '');
                    const url = accNoDash && doc
                        ? `https://www.sec.gov/Archives/edgar/data/${cikNum}/${accNoDash}/${doc}`
                        : `https://www.sec.gov/edgar/browse/?CIK=${entry.cik}`;
                    const item: SecFilingEntry = {
                        form,
                        filingDate: String(dates[i] ?? ''),
                        reportDate: String(reports[i] ?? ''),
                        accessionNumber: acc,
                        primaryDocument: doc,
                        description: String(descs[i] ?? form),
                        url,
                    };
                    if (form === '4' || form === '4/A' || form.startsWith('SC 13')) {
                        if (insiders.length < 25) insiders.push(item);
                    }
                    if (/^(10-K|10-Q|8-K|20-F|6-K|S-1|DEF 14A|4|SC 13D|SC 13G)/.test(form)) {
                        filings.push(item);
                    }
                }
                return { ticker, cik: entry.cik, name: sub.name ?? entry.description, filings, insiders };
            });
            return { status: 200, body: payload };
        } catch (err) {
            return { status: 502, body: { error: err instanceof Error ? err.message : 'Failed to fetch SEC filings' } };
        }
    };

    const getFinancialsResponse = async (tickerRaw: string): Promise<MarketHttpResult> => {
        const ticker = stripVenuePrefix(tickerRaw || 'AAPL');
        try {
            const entry = await resolveCik(ticker);
            if (!entry) {
                return { status: 200, body: { ticker, cik: null, name: ticker, annual: [], quarterly: [], kpis: null } };
            }
                    const payload = await cached(`sec:facts:${entry.cik}`, SEC_DETAIL_TTL_MS, async () => {
                const raw = (await fetchJson(`${SEC_FACTS_URL}/CIK${entry.cik}.json`)) as {
                    entityName?: string;
                    facts?: Record<
                        string,
                        Record<
                            string,
                            {
                                units?: Record<
                                    string,
                                    Array<{ start?: string; end?: string; val?: number; fy?: number; fp?: string; form?: string; filed?: string }>
                                >;
                            }
                        >
                    >;
                };
                return parseSecCompanyFacts(ticker, entry.cik, raw.entityName ?? entry.description, raw.facts);
            });
            return { status: 200, body: payload };
        } catch (err) {
            return { status: 502, body: { error: err instanceof Error ? err.message : 'Failed to fetch SEC XBRL financials' } };
        }
    };

    const getScreenerResponse = async (): Promise<MarketHttpResult> => {
        try {
            const data = await cached('free:screener:v1', RESEARCH_TTL_MS, async () => {
                const [nqScreener, snap] = await Promise.all([
                    fetchNasdaqJson(fetchJson, 'https://api.nasdaq.com/api/screener/stocks?tableonly=true&limit=60&offset=0'),
                    getSectorAndIndexSnapshots(),
                ]);

                const rowsRaw =
                    ((nqScreener as { data?: { table?: { rows?: Array<Record<string, string>> } } } | null)?.data?.table?.rows) ?? [];
                const equities = rowsRaw.map((r) => ({
                    ticker: String(r.symbol ?? '').trim().toUpperCase(),
                    name: String(r.name ?? '').trim(),
                    price: parseMoneyNum(r.lastsale),
                    change: parseMoneyNum(r.netchange),
                    changePct: parsePctNum(r.pctchange),
                    marketCap: String(r.marketCap ?? ''),
                }));

                return {
                    source: equities.length > 0 ? 'nasdaq+yahoo' : 'yahoo',
                    sectors: snap.sectors,
                    indices: snap.indices,
                    equities,
                };
            });
            return { status: 200, body: data };
        } catch (err) {
            return { status: 502, body: { error: err instanceof Error ? err.message : 'Failed to fetch screener' } };
        }
    };

    const getMacroResponse = async (): Promise<MarketHttpResult> => {
        try {
            const data = await cached('free:macro:v1', MACRO_TTL_MS, async () => {
                const year = new Date().getUTCFullYear();
                let dgs10History: Array<{ date: string; value: number }> = [];
                const [treasuryCsv, fredSeries, nqEcon, cftcCot, tnxQuote, cnbc10y] = await Promise.all([
                    fetchText(
                        `https://home.treasury.gov/resource-center/data-chart-center/interest-rates/daily-treasury-rates.csv/${year}/all?type=daily_treasury_yield_curve&field_tdr_date_value=${year}&page&_format=csv`,
                    ).catch(() => ''),
                    Promise.all(
                        [
                            { id: 'FEDFUNDS', label: 'Fed Funds Effective (FEDFUNDS)' },
                            { id: 'SOFR', label: 'SOFR Overnight Rate (SOFR)' },
                            { id: 'DGS2', label: 'US 2Y Treasury Yield (DGS2)' },
                            { id: 'DGS10', label: 'US 10Y Treasury Yield (DGS10)' },
                            { id: 'T10Y2Y', label: '10Y - 2Y Yield Curve Spread (T10Y2Y)' },
                            { id: 'T10Y3M', label: '10Y - 3M Yield Curve Spread (T10Y3M)' },
                            { id: 'VIXCLS', label: 'CBOE Volatility Index (VIXCLS)' },
                            { id: 'UNRATE', label: 'US Unemployment Rate (UNRATE)' },
                            { id: 'CPIAUCSL', label: 'US CPI Index (CPIAUCSL)' },
                            { id: 'GDP', label: 'US Nominal GDP ($B, GDP)' },
                            { id: 'M2SL', label: 'US M2 Money Supply ($B, M2SL)' },
                            { id: 'CP', label: 'US Corporate Profits After Tax ($B, CP)' },
                            { id: 'NCBEILQ027S', label: 'US Nonfin. Corp. Equities MV ($M, NCBEILQ027S)' },
                            { id: 'BOGZ1FL893064105Q', label: 'US Total Corporate Equities MV ($M, BOGZ1FL893064105Q)' },
                            { id: 'BAMLH0A0HYM2', label: 'ICE BofA High-Yield OAS (BAMLH0A0HYM2)' },
                            { id: 'BAA10Y', label: 'Moody BAA - 10Y Spread (BAA10Y)' },
                            { id: 'INDPRO', label: 'Industrial Production / PMI Proxy (INDPRO)' },
                        ].map(async (s) => {
                            try {
                                const csv = await fetchText(`https://fred.stlouisfed.org/graph/fredgraph.csv?id=${s.id}`);
                                if (s.id === 'DGS10') dgs10History = parseFredHistorySeries(csv, 12);
                                return parseFredLast(s.id, s.label, csv);
                            } catch {
                                return null;
                            }
                        }),
                    ),
                    fetchNasdaqJson(fetchJson, 'https://api.nasdaq.com/api/calendar/economicevents'),
                    fetchJson('https://publicreporting.cftc.gov/resource/gpe5-46if.json?$limit=18&$order=report_date_as_yyyy_mm_dd%20DESC').catch(
                        () => null,
                    ),
                    fetchYahooQuote(fetchJson, '^TNX', fetchYahooAuthedJson).catch(() => null),
                    fetchJson('https://quote.cnbc.com/quote-html-webservice/restQuote/symbolType/symbol?symbols=US10Y&output=json').catch(
                        () => null,
                    ),
                ]);

                const yieldCurve = parseTreasuryYieldCsv(treasuryCsv);
                const fredFiltered = fredSeries.filter((x): x is NonNullable<typeof x> => Boolean(x));
                const tnxPrice = typeof tnxQuote?.price === 'number' && Number.isFinite(tnxQuote.price) ? tnxQuote.price : null;
                const tnxYield = tnxPrice != null ? (tnxPrice > 12 ? tnxPrice / 10 : tnxPrice) : null;
                const cnbcQuote = (cnbc10y as { FormattedQuoteResult?: { FormattedQuote?: Array<{ last?: string; change?: string }> } } | null)
                    ?.FormattedQuoteResult?.FormattedQuote?.[0];
                const cnbcYield = parsePctNum(cnbcQuote?.last) ?? null;
                const live10y =
                    tnxYield != null && tnxYield > 1.0 && tnxYield < 12
                        ? tnxYield
                        : cnbcYield != null && cnbcYield > 1.0 && cnbcYield < 12
                          ? cnbcYield
                          : null;
                if (live10y != null) {
                    const todayIso = new Date().toISOString().slice(0, 10);
                    const dgs10Idx = fredFiltered.findIndex((f) => f.id === 'DGS10');
                    const dgs10Prev = dgs10Idx >= 0 ? fredFiltered[dgs10Idx] : null;
                    const tnxChg =
                        typeof tnxQuote?.change === 'number' && Number.isFinite(tnxQuote.change)
                            ? tnxQuote.change > 1 || tnxQuote.change < -1
                                ? tnxQuote.change / 10
                                : tnxQuote.change
                            : parsePctNum(cnbcQuote?.change) ?? dgs10Prev?.change ?? 0;
                    if (!dgs10Prev || todayIso > normalizeUsDateIso(dgs10Prev.date)) {
                        const updated = { id: 'DGS10', name: 'US 10Y Treasury Yield (DGS10)', date: todayIso, value: live10y, change: tnxChg };
                        if (dgs10Idx >= 0) fredFiltered[dgs10Idx] = updated;
                        else fredFiltered.push(updated);
                    }
                    // Also keep yieldCurve['10 Yr'] fresh so Treasury curve and FRED DGS10 never diverge on delayed CSV
                    if (yieldCurve && todayIso > normalizeUsDateIso(yieldCurve.date)) {
                        yieldCurve.date = todayIso;
                        const yc10 = yieldCurve.yields.find((y) => /10\s*y/i.test(y.tenor));
                        if (yc10) yc10.rate = live10y;
                        else yieldCurve.yields.push({ tenor: '10 Yr', rate: live10y });
                    }
                }
                const econRows =
                    ((nqEcon as { data?: { rows?: Array<Record<string, string>> } } | null)?.data?.rows ?? []).slice(0, 25);
                const econAsOf = (nqEcon as { data?: { asOf?: string } } | null)?.data?.asOf ?? '';
                const cotRows = Array.isArray(cftcCot)
                    ? (cftcCot as Array<Record<string, unknown>>).slice(0, 15).map((r) => ({
                          market: String(r.market_and_exchange_names ?? ''),
                          date: String(r.report_date_as_yyyy_mm_dd ?? '').slice(0, 10),
                          openInterest: Number(r.open_interest_all ?? 0) || 0,
                          assetMgrLong: Number(r.asset_mgr_positions_long ?? 0) || 0,
                          assetMgrShort: Number(r.asset_mgr_positions_short ?? 0) || 0,
                          levLong: Number(r.lev_money_positions_long ?? 0) || 0,
                          levShort: Number(r.lev_money_positions_short ?? 0) || 0,
                      }))
                    : [];

                return {
                    source: 'treasury+fred+nasdaq+cftc',
                    yieldCurve,
                    fred: fredFiltered,
                    dgs10History,
                    econAsOf,
                    economicEvents: econRows,
                    cot: cotRows,
                };
            });
            return { status: 200, body: data };
        } catch (err) {
            return { status: 502, body: { error: err instanceof Error ? err.message : 'Failed to fetch macro data' } };
        }
    };

    const getBundleResponse = async (
        tickerRaw: string,
        reqHeaders: Record<string, string | string[] | undefined> = {},
    ): Promise<MarketHttpResult> => {
        const ticker = stripVenuePrefix(tickerRaw || 'AAPL');
        try {
            const [cloudBundle, publicBundle] = await Promise.all([
                cloudRequest(reqHeaders, `/cloud/research/bundle/${encodeURIComponent(ticker)}`),
                cached(`free:bundle:${ticker}`, RESEARCH_TTL_MS, async () => {
                    const ySym = yahooSymbol(ticker);
                    const [
                        yhOptions,
                        yhSummary,
                        yhNews,
                        gNewsXml,
                        nqOptions,
                        nqSummary,
                        nqInsiders,
                        nqInst,
                        nqSurprise,
                        nqForecast,
                        nqRatings,
                        nqShort,
                        nqEarnCal,
                        apewisdom,
                        snap,
                    ] = await Promise.all([
                        fetchYahooAuthedJson(`https://query2.finance.yahoo.com/v7/finance/options/${encodeURIComponent(ySym)}`),
                        fetchYahooAuthedJson(
                            `https://query2.finance.yahoo.com/v10/finance/quoteSummary/${encodeURIComponent(ySym)}?modules=price,earnings,earningsTrend,recommendationTrend,institutionOwnership,insiderTransactions,financialData,defaultKeyStatistics,calendarEvents,assetProfile`,
                        ),
                        fetchJson(`https://query2.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(ySym)}&newsCount=10`).catch(() => null),
                        fetchText(`https://news.google.com/rss/search?q=${encodeURIComponent(`${ticker} stock`)}&hl=en-US&gl=US&ceid=US:en`).catch(() => ''),
                        fetchNasdaqJson(fetchJson, `https://api.nasdaq.com/api/quote/${encodeURIComponent(ticker)}/option-chain?assetclass=stocks&limit=30`),
                        fetchNasdaqJson(fetchJson, `https://api.nasdaq.com/api/quote/${encodeURIComponent(ticker)}/summary?assetclass=stocks`),
                        fetchNasdaqJson(fetchJson, `https://api.nasdaq.com/api/company/${encodeURIComponent(ticker)}/insider-trades?limit=20&type=ALL`),
                        fetchNasdaqJson(fetchJson, `https://api.nasdaq.com/api/company/${encodeURIComponent(ticker)}/institutional-holdings?limit=20&type=TOTAL`),
                        fetchNasdaqJson(fetchJson, `https://api.nasdaq.com/api/company/${encodeURIComponent(ticker)}/earnings-surprise`),
                        fetchNasdaqJson(fetchJson, `https://api.nasdaq.com/api/analyst/${encodeURIComponent(ticker)}/earnings-forecast`),
                        fetchNasdaqJson(fetchJson, `https://api.nasdaq.com/api/analyst/${encodeURIComponent(ticker)}/ratings`),
                        fetchNasdaqJson(fetchJson, `https://api.nasdaq.com/api/quote/${encodeURIComponent(ticker)}/short-interest?assetClass=stocks`),
                        fetchNasdaqJson(fetchJson, 'https://api.nasdaq.com/api/calendar/earnings'),
                        fetchJson('https://apewisdom.io/api/v1.0/filter/all-stocks/page/1').catch(() => null),
                        getSectorAndIndexSnapshots().catch(() => ({ sectors: [] })),
                    ]);

                    const yhNewsItems =
                        ((yhNews as { news?: Array<{ title?: string; publisher?: string; link?: string; providerPublishTime?: number }> } | null)?.news ?? [])
                            .map((n) => ({
                                title: String(n.title ?? ''),
                                publisher: String(n.publisher ?? ''),
                                link: String(n.link ?? ''),
                                publishedAt: n.providerPublishTime ? new Date(n.providerPublishTime * 1000).toISOString() : '',
                            }))
                            .filter((n) => n.title);
                    const newsItems = yhNewsItems.length > 0 ? yhNewsItems : parseGoogleNewsRss(gNewsXml);

                    const buzzList =
                        ((apewisdom as { results?: Array<Record<string, unknown>> } | null)?.results ?? []).slice(0, 20).map((b) => ({
                            rank: Number(b.rank ?? 0),
                            ticker: String(b.ticker ?? ''),
                            name: String(b.name ?? ''),
                            mentions: Number(b.mentions ?? 0),
                            upvotes: Number(b.upvotes ?? 0),
                            rank24hAgo: Number(b.rank_24h_ago ?? 0),
                        }));

                    return {
                        options: yhOptions,
                        nasdaqOptions: (nqOptions as { data?: unknown } | null)?.data ?? null,
                        summary: yhSummary,
                        nasdaqSummary: (nqSummary as { data?: unknown } | null)?.data ?? null,
                        insiders: (nqInsiders as { data?: unknown } | null)?.data ?? null,
                        institutional: (nqInst as { data?: unknown } | null)?.data ?? null,
                        earningsSurprise: (nqSurprise as { data?: unknown } | null)?.data ?? null,
                        earningsForecast: (nqForecast as { data?: unknown } | null)?.data ?? null,
                        analystRatings: (nqRatings as { data?: unknown } | null)?.data ?? null,
                        shortInterest: (nqShort as { data?: unknown } | null)?.data ?? null,
                        earningsCalendar: ((nqEarnCal as { data?: { rows?: unknown[] } } | null)?.data?.rows ?? []).slice(0, 15),
                        news: newsItems,
                        buzz: buzzList,
                        sectors: snap.sectors,
                    };
                }),
            ]);

            return {
                status: 200,
                body: {
                    ticker,
                    source: cloudBundle ? 'cloud+free' : 'free-public-apis',
                    ...(typeof cloudBundle === 'object' && cloudBundle ? cloudBundle : {}),
                    ...(typeof publicBundle === 'object' && publicBundle ? publicBundle : {}),
                },
            };
        } catch (err) {
            return { status: 502, body: { error: err instanceof Error ? err.message : 'Failed to load market research bundle' } };
        }
    };

    const getValuationsResponse = async (): Promise<MarketHttpResult> => {
        const universe = [
            'AAPL', 'MSFT', 'NVDA', 'AMZN', 'GOOGL', 'META', 'TSLA', 'AVGO', 'BRK-B', 'JPM', 'LLY', 'COST', 'NFLX', 'AMD', 'V',
            'SPY', 'QQQ', 'IWM', 'DIA', 'SPX', 'NDX', 'DJI', 'RUT', 'VIX',
        ];
        try {
            const rows = await cached('free:valuations:v1', RESEARCH_TTL_MS, async () => {
                const out: Array<Record<string, unknown>> = [];
                // Step gently (4 concurrent) to avoid upstream rate limits
                for (let i = 0; i < universe.length; i += 4) {
                    const batch = universe.slice(i, i + 4);
                    const res = await Promise.all(
                        batch.map(async (ticker) => {
                            try {
                                const { bars } = await fetchBarsWithFallback(ticker, 'D', 300);
                                if (bars.length < 5) return null;
                                const v = computeServerTrendValuation(ticker, bars);
                                return v;
                            } catch {
                                return null;
                            }
                        }),
                    );
                    for (const item of res) {
                        if (item) out.push(item);
                    }
                }
                return out;
            });
            return { status: 200, body: { valuations: rows } };
        } catch (err) {
            return { status: 502, body: { error: err instanceof Error ? err.message : 'Failed to load valuations' } };
        }
    };

    const dispatch = async (
        pathname: string,
        searchParams: URLSearchParams,
        headers: Record<string, string | string[] | undefined> = {},
    ): Promise<MarketHttpResult | null> => {
        const clean = pathname.replace(/^\/api/, '');
        switch (clean) {
            case '/market/stocks/logo':
                return getLogoResponse(searchParams.get('ticker') ?? '');
            case '/market/stocks/universe':
                return getUniverseResponse();
            case '/market/stocks/bars':
                return getBarsResponse(
                    searchParams.get('ticker') ?? 'AAPL',
                    searchParams.get('tf') ?? 'D',
                    searchParams.get('limit'),
                    headers,
                    searchParams.get('from'),
                    searchParams.get('to'),
                );
            case '/market/stocks/quote':
                return getQuoteResponse(searchParams.get('ticker') ?? 'AAPL');
            case '/market/research/filings':
                return getFilingsResponse(searchParams.get('ticker') ?? 'AAPL');
            case '/market/research/financials':
                return getFinancialsResponse(searchParams.get('ticker') ?? 'AAPL');
            case '/market/research/screener':
                return getScreenerResponse();
            case '/market/research/macro':
                return getMacroResponse();
            case '/market/research/valuations':
                return getValuationsResponse();
            case '/market/research/bundle':
                return getBundleResponse(searchParams.get('ticker') ?? 'AAPL', headers);
            default:
                return null;
        }
    };

    return {
        dispatch,
        getLogoResponse,
        getUniverseResponse,
        getBarsResponse,
        getQuoteResponse,
        getFilingsResponse,
        getFinancialsResponse,
        getScreenerResponse,
        getMacroResponse,
        getValuationsResponse,
        getBundleResponse,
    };
}

async function fetchNasdaqJson(fetchJson: (url: string) => Promise<unknown>, url: string): Promise<unknown | null> {
    try {
        const res = await fetchJson(url);
        if (res && typeof res === 'object' && 'data' in res) return res;
        return null;
    } catch {
        return null;
    }
}

function parseMoneyNum(raw: unknown): number | undefined {
    const n = Number(String(raw ?? '').replace(/[$,%\s,]/g, ''));
    return Number.isFinite(n) ? n : undefined;
}

function parsePctNum(raw: unknown): number | undefined {
    const n = Number(String(raw ?? '').replace(/[%\s,]/g, ''));
    return Number.isFinite(n) ? n : undefined;
}

function normalizeUsDateIso(raw: string): string {
    const trimmed = raw.trim();
    const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(trimmed);
    if (m) return `${m[3]!}-${m[1]!.padStart(2, '0')}-${m[2]!.padStart(2, '0')}`;
    return trimmed.slice(0, 10);
}

function parseTreasuryYieldCsv(csv: string): { date: string; yields: Array<{ tenor: string; rate: number }> } | null {
    const lines = csv.trim().split(/\r?\n/).filter(Boolean);
    if (lines.length < 2) return null;
    const headers = lines[0]!.split(',').map((s) => s.replace(/^"|"$/g, '').trim());
    const rows = lines.slice(1).map((line) => line.split(',').map((s) => s.replace(/^"|"$/g, '').trim()));
    // Scan all rows to find the most recent observation date cleanly using normalized ISO YYYY-MM-DD
    let latest = rows[0]!;
    let latestIso = '';
    for (const row of rows) {
        const iso = normalizeUsDateIso(row[0] ?? '');
        if (/^\d{4}-\d{2}-\d{2}$/.test(iso) && iso > latestIso) {
            latestIso = iso;
            latest = row;
        }
    }
    const yields: Array<{ tenor: string; rate: number }> = [];
    for (let i = 1; i < headers.length; i += 1) {
        const rate = Number(latest[i]);
        if (Number.isFinite(rate)) yields.push({ tenor: headers[i]!, rate });
    }
    return { date: latest[0] ?? '', yields };
}

function parseFredHistorySeries(csv: string, years = 12): Array<{ date: string; value: number }> {
    const cutoffIso = new Date(Date.now() - years * 365.25 * 86_400_000).toISOString().slice(0, 10);
    const lines = csv.trim().split(/\r?\n/).filter(Boolean);
    const all: Array<{ date: string; value: number }> = [];
    for (let i = 1; i < lines.length; i += 1) {
        const [d, v] = lines[i]!.split(',');
        const n = Number(v);
        if (d && d >= cutoffIso && Number.isFinite(n)) all.push({ date: d, value: n });
    }
    if (all.length <= 650) return all;
    const out: Array<{ date: string; value: number }> = [];
    for (let i = 0; i < all.length - 1; i += 5) out.push(all[i]!);
    out.push(all[all.length - 1]!);
    return out;
}

function parseFredLast(id: string, name: string, csv: string): { id: string; name: string; date: string; value: number; change: number } | null {
    const lines = csv.trim().split(/\r?\n/).filter(Boolean);
    const valid: Array<{ date: string; val: number }> = [];
    for (let i = lines.length - 1; i >= 1 && valid.length < 2; i -= 1) {
        const [d, v] = lines[i]!.split(',');
        const n = Number(v);
        if (d && Number.isFinite(n)) valid.push({ date: d, val: n });
    }
    if (valid.length === 0) return null;
    const latest = valid[0]!;
    const prev = valid[1];
    return {
        id,
        name,
        date: latest.date,
        value: latest.val,
        change: prev ? latest.val - prev.val : 0,
    };
}

function firstHeader(v: string | string[] | undefined): string | undefined {
    if (Array.isArray(v)) return v[0]?.trim() || undefined;
    return typeof v === 'string' ? v.trim() || undefined : undefined;
}

function stripVenuePrefix(raw: string): string {
    const clean = raw.trim().toUpperCase();
    const idx = clean.indexOf(':');
    return idx >= 0 ? clean.slice(idx + 1) : clean;
}

function normalizeExchange(raw: string): string {
    const u = raw.trim().toUpperCase();
    if (u.includes('NASDAQ')) return 'NASDAQ';
    if (u.includes('NYSE') || u === 'NYQ' || u === 'NMS') return 'NYSE';
    if (u.includes('AMEX') || u === 'ASE') return 'AMEX';
    if (u.includes('CBOE') || u.includes('BATS') || u === 'BTS') return 'BATS';
    return u || 'NASDAQ';
}

function normalizeServiceTf(raw: string): string {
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
    return u;
}

function yahooParamsForTf(tfRaw: string): { interval: string; range: string; aggregateMin: number | null; spanMs: number } {
    const tf = normalizeServiceTf(tfRaw);
    switch (tf) {
        case '1':
            return { interval: '1m', range: '7d', aggregateMin: null, spanMs: 7 * 86_400_000 };
        case '2':
            return { interval: '2m', range: '1mo', aggregateMin: null, spanMs: 30 * 86_400_000 };
        case '3':
            return { interval: '1m', range: '7d', aggregateMin: 3, spanMs: 7 * 86_400_000 };
        case '5':
            return { interval: '5m', range: '1mo', aggregateMin: null, spanMs: 30 * 86_400_000 };
        case '10':
            return { interval: '5m', range: '1mo', aggregateMin: 10, spanMs: 30 * 86_400_000 };
        case '15':
            return { interval: '15m', range: '1mo', aggregateMin: null, spanMs: 30 * 86_400_000 };
        case '30':
            return { interval: '30m', range: '1mo', aggregateMin: null, spanMs: 30 * 86_400_000 };
        case '60':
            return { interval: '60m', range: '6mo', aggregateMin: null, spanMs: 180 * 86_400_000 };
        case '120':
            return { interval: '60m', range: '1y', aggregateMin: 120, spanMs: 365 * 86_400_000 };
        case '180':
            return { interval: '60m', range: '1y', aggregateMin: 180, spanMs: 365 * 86_400_000 };
        case '240':
            return { interval: '60m', range: '2y', aggregateMin: 240, spanMs: 730 * 86_400_000 };
        case 'W':
            return { interval: '1wk', range: '10y', aggregateMin: null, spanMs: 3650 * 86_400_000 };
        case 'M':
            return { interval: '1mo', range: 'max', aggregateMin: null, spanMs: 7300 * 86_400_000 };
        case 'D':
        default:
            return { interval: '1d', range: '10y', aggregateMin: null, spanMs: 3650 * 86_400_000 };
    }
}

function aggregateMarketBars(bars: MarketBar[], bucketMs: number): MarketBar[] {
    const grouped = new Map<number, MarketBar>();
    for (const b of bars) {
        const k = Math.floor(b.time / bucketMs) * bucketMs;
        const prev = grouped.get(k);
        if (!prev) grouped.set(k, { ...b, time: k });
        else {
            prev.high = Math.max(prev.high, b.high);
            prev.low = Math.min(prev.low, b.low);
            prev.close = b.close;
            prev.volume += b.volume;
        }
    }
    return [...grouped.values()].sort((a, b) => a.time - b.time);
}

function sliceBarsRange(bars: MarketBar[], limit: number, fromMs?: number, toMs?: number): MarketBar[] {
    let out = bars;
    if (fromMs !== undefined) out = out.filter((b) => b.time >= fromMs);
    if (toMs !== undefined) out = out.filter((b) => b.time <= toMs);
    if (out.length > limit) out = out.slice(-limit);
    return out;
}

async function fetchYahooBars(
    fetchJson: (url: string) => Promise<unknown>,
    ticker: string,
    tf: string,
    limit: number,
    fromMs?: number,
    toMs?: number,
    fetchAuthedJson?: (url: string) => Promise<unknown | null>,
): Promise<{ bars: MarketBar[]; meta: Record<string, unknown> }> {
    const { interval, range, aggregateMin, spanMs } = yahooParamsForTf(tf);
    const ySym = yahooSymbol(ticker);
    const nowSec = Math.floor(Date.now() / 1000);
    const windowQuery = toMs !== undefined
        ? `period1=${Math.floor((fromMs ?? (toMs - spanMs)) / 1000)}&period2=${Math.floor(toMs / 1000) || nowSec}`
        : `range=${range}`;
    const path = `/v8/finance/chart/${encodeURIComponent(ySym)}?interval=${interval}&${windowQuery}&includePrePost=true`;

    type YahooChartPayload = {
        chart?: {
            result?: Array<{
                meta?: Record<string, unknown>;
                timestamp?: number[];
                indicators?: { quote?: Array<{ open?: number[]; high?: number[]; low?: number[]; close?: number[]; volume?: number[] }> };
            }>;
        };
    };

    let data: YahooChartPayload | null = null;
    if (fetchAuthedJson && !toMs) {
        data = (await fetchAuthedJson(`https://query2.finance.yahoo.com${path}`)) as YahooChartPayload | null;
    }
    if (!data?.chart?.result?.[0]) {
        try {
            data = (await fetchJson(`https://query2.finance.yahoo.com${path}`)) as YahooChartPayload;
        } catch {
            data = (await fetchJson(`https://query1.finance.yahoo.com${path}`)) as YahooChartPayload;
        }
    }
    const result = data.chart?.result?.[0];
    if (!result) return { bars: [], meta: {} };
    const ts = result.timestamp ?? [];
    const q = result.indicators?.quote?.[0] ?? {};
    let bars: MarketBar[] = [];
    for (let i = 0; i < ts.length; i += 1) {
        const o = q.open?.[i];
        const h = q.high?.[i];
        const l = q.low?.[i];
        const c = q.close?.[i];
        if (o == null || h == null || l == null || c == null) continue;
        if (!Number.isFinite(o) || !Number.isFinite(h) || !Number.isFinite(l) || !Number.isFinite(c)) continue;
        bars.push({
            time: ts[i]! * 1000,
            open: o,
            high: h,
            low: l,
            close: c,
            volume: Number(q.volume?.[i] ?? 0) || 0,
        });
    }
    if (aggregateMin) {
        bars = aggregateMarketBars(bars, aggregateMin * 60_000);
    }
    bars.sort((a, b) => a.time - b.time);
    return { bars: sliceBarsRange(bars, limit, fromMs, toMs), meta: result.meta ?? {} };
}

async function fetchYahooQuote(
    fetchJson: (url: string) => Promise<unknown>,
    ticker: string,
    fetchAuthedJson?: (url: string) => Promise<unknown | null>,
): Promise<Record<string, unknown>> {
    const { bars, meta } = await fetchYahooBars(fetchJson, ticker, 'D', 2, undefined, undefined, fetchAuthedJson);
    const latest = bars[bars.length - 1];
    const prev = bars.length >= 2 ? bars[bars.length - 2]!.close : Number(meta.chartPreviousClose) || latest?.open || 0;
    const price = Number(meta.regularMarketPrice ?? latest?.close ?? 0);
    const change = price - prev;
    const changePct = prev ? (change / prev) * 100 : 0;
    return {
        ticker,
        price,
        prevClose: prev,
        change,
        changePct,
        volume: Number(meta.regularMarketVolume ?? latest?.volume ?? 0),
        fiftyTwoWeekHigh: meta.fiftyTwoWeekHigh,
        fiftyTwoWeekLow: meta.fiftyTwoWeekLow,
        currency: meta.currency ?? 'USD',
        exchange: meta.exchangeName,
        timezone: meta.exchangeTimezoneName,
    };
}

async function fetchNasdaqBars(
    fetchJson: (url: string) => Promise<unknown>,
    ticker: string,
    tfRaw: string,
    limit: number,
    fromMs?: number,
    toMs?: number,
): Promise<{ bars: MarketBar[]; meta: Record<string, unknown> }> {
    const tf = normalizeServiceTf(tfRaw);
    const nqSym = ticker.replace(/-/g, '.');
    const assetClass = nasdaqAssetClass(ticker);
    const intradayMin = /^\d+$/.test(tf) ? parseInt(tf, 10) : null;
    if (intradayMin && intradayMin > 0) {
        const url = `https://api.nasdaq.com/api/quote/${encodeURIComponent(nqSym)}/chart?assetclass=${assetClass}`;
        const payload = (await fetchNasdaqJson(fetchJson, url)) as {
            data?: { chart?: Array<{ x?: number; y?: number; z?: { volume?: string } }> };
        } | null;
        const pts = payload?.data?.chart ?? [];
        const raw1m: MarketBar[] = [];
        for (const p of pts) {
            if (typeof p.x !== 'number' || typeof p.y !== 'number' || !Number.isFinite(p.y)) continue;
            raw1m.push({
                time: p.x,
                open: p.y,
                high: p.y,
                low: p.y,
                close: p.y,
                volume: parseMoneyNum(p.z?.volume) ?? 0,
            });
        }
        if (raw1m.length > 0) {
            const agg = intradayMin > 1 ? aggregateMarketBars(raw1m, intradayMin * 60_000) : raw1m.sort((a, b) => a.time - b.time);
            return { bars: sliceBarsRange(agg, limit, fromMs, toMs), meta: { currency: 'USD', symbol: ticker } };
        }
    }

    const to = toMs ? new Date(toMs) : new Date();
    const from = fromMs ? new Date(fromMs) : new Date(to.getTime() - 11 * 365 * 86_400_000);
    const fmt = (d: Date) => d.toISOString().slice(0, 10);
    const url = `https://api.nasdaq.com/api/quote/${encodeURIComponent(nqSym)}/historical?assetclass=${assetClass}&fromdate=${fmt(from)}&limit=${Math.min(3200, Math.max(limit, 300))}&todate=${fmt(to)}`;
    const payload = (await fetchNasdaqJson(fetchJson, url)) as {
        data?: { tradesTable?: { rows?: Array<Record<string, string>> } };
    } | null;
    const rows = payload?.data?.tradesTable?.rows ?? [];
    let bars: MarketBar[] = [];
    for (const r of rows) {
        const ms = Date.parse(String(r.date ?? ''));
        const close = parseMoneyNum(r.close);
        const open = parseMoneyNum(r.open) ?? close;
        const high = parseMoneyNum(r.high) ?? close;
        const low = parseMoneyNum(r.low) ?? close;
        if (!Number.isFinite(ms) || close == null || open == null || high == null || low == null) continue;
        bars.push({
            time: ms,
            open,
            high,
            low,
            close,
            volume: parseMoneyNum(r.volume) ?? 0,
        });
    }
    bars.sort((a, b) => a.time - b.time);
    if (tf === 'W') bars = aggregateMarketBars(bars, 7 * 86_400_000);
    else if (tf === 'M') bars = aggregateMarketBars(bars, 30 * 86_400_000);
    return { bars: sliceBarsRange(bars, limit, fromMs, toMs), meta: { currency: 'USD', symbol: ticker } };
}

function parseGoogleNewsRss(xml: string): Array<{ title: string; publisher: string; link: string; publishedAt: string }> {
    if (!xml) return [];
    const out: Array<{ title: string; publisher: string; link: string; publishedAt: string }> = [];
    const items = xml.match(/<item>[\s\S]*?<\/item>/g) ?? [];
    for (const item of items.slice(0, 12)) {
        const tag = (name: string): string => {
            const m = new RegExp(`<${name}[^>]*>([\\s\\S]*?)<\\/${name}>`).exec(item);
            return m ? m[1]!.replace(/<!\[CDATA\[|\]\]>/g, '').trim() : '';
        };
        const title = decodeHtmlEntities(tag('title'));
        const link = tag('link');
        const publisher = decodeHtmlEntities(tag('source')) || 'Google News';
        const pubDate = tag('pubDate');
        const parsedMs = pubDate ? Date.parse(pubDate) : NaN;
        if (title && link) {
            out.push({
                title,
                publisher,
                link,
                publishedAt: Number.isFinite(parsedMs) ? new Date(parsedMs).toISOString() : '',
            });
        }
    }
    return out;
}

function decodeHtmlEntities(s: string): string {
    return s
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&#39;|&apos;/g, "'");
}

function nasdaqAssetClass(ticker: string): 'stocks' | 'etf' | 'index' {
    const u = ticker.trim().toUpperCase();
    if (/^(SPX|NDX|DJI|RUT|VIX)$/.test(u)) return 'index';
    if (/^(SPY|QQQ|IWM|DIA|VOO|VTI|SMH|ARKK|TLT|GLD|SLV|XL[A-Z]+)$/.test(u)) return 'etf';
    return 'stocks';
}

function computeServerTrendValuation(ticker: string, rawBars: MarketBar[]): Record<string, unknown> {
    const bars = [...rawBars].filter((b) => b.close > 0).sort((a, b) => a.time - b.time);
    const n = bars.length;
    let sumX = 0;
    let sumY = 0;
    let sumXX = 0;
    let sumXY = 0;
    const ys = new Array<number>(n);
    for (let i = 0; i < n; i += 1) {
        const y = Math.log(bars[i]!.close);
        ys[i] = y;
        sumX += i;
        sumY += y;
        sumXX += i * i;
        sumXY += i * y;
    }
    const denom = n * sumXX - sumX * sumX;
    const slope = Math.abs(denom) > 1e-12 ? (n * sumXY - sumX * sumY) / denom : 0;
    const intercept = (sumY - slope * sumX) / n;
    let ssRes = 0;
    for (let i = 0; i < n; i += 1) {
        const r = ys[i]! - (intercept + slope * i);
        ssRes += r * r;
    }
    const sigma = Math.max(0.015, Math.sqrt(ssRes / Math.max(1, n - 2)));
    const fairValue = Math.exp(intercept + slope * (n - 1));
    const currentPrice = bars[n - 1]!.close;
    const zScore = (ys[n - 1]! - (intercept + slope * (n - 1))) / sigma;
    const upsidePct = ((fairValue - currentPrice) / currentPrice) * 100;
    const regime =
        zScore <= -1.25
            ? 'Deep Value'
            : zScore <= -0.35
              ? 'Undervalued'
              : zScore < 0.35
                ? 'Fair Value'
                : zScore < 1.25
                  ? 'Premium'
                  : 'Overvalued';
    return {
        ticker,
        assetType: nasdaqAssetClass(ticker),
        currentPrice,
        fairValue,
        upsidePct,
        zScore,
        regime,
    };
}

function yahooSymbol(ticker: string): string {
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

function parseSecCompanyFacts(
    ticker: string,
    cik: string,
    name: string,
    factsRoot:
        | Record<
              string,
              Record<
                  string,
                  {
                      units?: Record<
                          string,
                          Array<{ start?: string; end?: string; val?: number; fy?: number; fp?: string; form?: string; filed?: string }>
                      >;
                  }
              >
          >
        | undefined,
): { ticker: string; cik: string; name: string; annual: FinancialPeriodRow[]; quarterly: FinancialPeriodRow[]; kpis: Record<string, number | null> } {
    const usGaap = factsRoot?.['us-gaap'] ?? {};
    const dei = factsRoot?.dei ?? {};

    const collectSeries = (
        dict: typeof usGaap,
        tags: readonly string[],
        unitPref: readonly string[],
        forms: ReadonlySet<string>,
        mode: 'annual-flow' | 'quarterly-flow' | 'instant',
    ): Map<string, { val: number; filed: string; end: string; tagIdx: number; durDays: number | null }> => {
        const out = new Map<string, { val: number; filed: string; end: string; tagIdx: number; durDays: number | null }>();
        for (let tagIdx = 0; tagIdx < tags.length; tagIdx += 1) {
            const tag = tags[tagIdx]!;
            const units = dict[tag]?.units;
            if (!units) continue;
            const unitKey = unitPref.find((u) => Array.isArray(units[u])) ?? Object.keys(units)[0];
            if (!unitKey) continue;
            for (const row of units[unitKey] ?? []) {
                if (!row.form || !forms.has(row.form) || typeof row.val !== 'number' || !row.end) continue;
                let durDays: number | null = null;
                if (row.start) {
                    const sMs = Date.parse(row.start);
                    const eMs = Date.parse(row.end);
                    if (Number.isFinite(sMs) && Number.isFinite(eMs) && eMs > sMs) {
                        durDays = (eMs - sMs) / 86_400_000;
                    }
                }
                if (mode === 'annual-flow' && durDays != null && durDays < 270) {
                    // Reject quarterly/partial snippets inside comparative 10-K filings
                    continue;
                }
                if (mode === 'quarterly-flow' && durDays != null && durDays > 130) {
                    // Reject 6M / 9M YTD cumulative figures when standalone 3M quarters are needed
                    continue;
                }
                // Key by fiscal period end (YYYY-MM) so 3 comparative years inside a single 10-K never overwrite each other
                const key = row.end.slice(0, 7);
                const filedStr = String(row.filed ?? row.end);
                const prev = out.get(key);
                const isBetter =
                    !prev ||
                    tagIdx < prev.tagIdx ||
                    (tagIdx === prev.tagIdx &&
                        (row.end > prev.end || (row.end === prev.end && filedStr > prev.filed)));
                if (isBetter) {
                    out.set(key, { val: row.val, filed: filedStr, end: row.end, tagIdx, durDays });
                }
            }
        }
        return out;
    };

    const buildRows = (forms: ReadonlySet<string>, isAnnual: boolean): FinancialPeriodRow[] => {
        const flowMode = isAnnual ? 'annual-flow' : 'quarterly-flow';
        const rev = collectSeries(
            usGaap,
            [
                'RevenueFromContractWithCustomerExcludingAssessedTax',
                'RevenueFromContractWithCustomerIncludingAssessedTax',
                'SalesRevenueNet',
                'Revenues',
            ],
            ['USD'],
            forms,
            flowMode,
        );
        const gp = collectSeries(usGaap, ['GrossProfit'], ['USD'], forms, flowMode);
        const op = collectSeries(usGaap, ['OperatingIncomeLoss'], ['USD'], forms, flowMode);
        const ni = collectSeries(usGaap, ['NetIncomeLoss', 'ProfitLoss'], ['USD'], forms, flowMode);
        const eps = collectSeries(usGaap, ['EarningsPerShareDiluted', 'EarningsPerShareBasic'], ['USD/shares'], forms, flowMode);
        const ocf = collectSeries(usGaap, ['NetCashProvidedByUsedInOperatingActivities'], ['USD'], forms, flowMode);
        const capex = collectSeries(
            usGaap,
            [
                'PaymentsToAcquirePropertyPlantAndEquipment',
                'PaymentsToAcquireProductiveAssets',
                'PaymentsToAcquirePropertyPlantAndEquipmentAndIntangibleAssets',
            ],
            ['USD'],
            forms,
            flowMode,
        );
        const assets = collectSeries(usGaap, ['Assets'], ['USD'], forms, 'instant');
        const equity = collectSeries(usGaap, ['StockholdersEquity'], ['USD'], forms, 'instant');
        const debt = collectSeries(usGaap, ['LongTermDebt', 'LongTermDebtNoncurrent', 'DebtCurrent'], ['USD'], forms, 'instant');
        const cash = collectSeries(usGaap, ['CashAndCashEquivalentsAtCarryingValue'], ['USD'], forms, 'instant');
        const buybacks = collectSeries(usGaap, ['PaymentsForRepurchaseOfCommonStock'], ['USD'], forms, flowMode);
        const sharesUsGaap = collectSeries(
            usGaap,
            ['WeightedAverageNumberOfDilutedSharesOutstanding', 'CommonStockSharesOutstanding'],
            ['shares'],
            forms,
            'instant',
        );
        const sharesDei = collectSeries(dei, ['EntityCommonStockSharesOutstanding'], ['shares'], forms, 'instant');
        const shares = sharesUsGaap.size > 0 ? sharesUsGaap : sharesDei;

        const periods = new Set<string>([...rev.keys(), ...ni.keys(), ...assets.keys()]);
        const rows: FinancialPeriodRow[] = [...periods]
            .map((periodMonth): FinancialPeriodRow => {
                const ocfVal = ocf.get(periodMonth)?.val;
                const capexVal = capex.get(periodMonth)?.val;
                const fcf = ocfVal !== undefined ? ocfVal - Math.abs(capexVal ?? 0) : undefined;
                const periodEnd =
                    eps.get(periodMonth)?.end ??
                    rev.get(periodMonth)?.end ??
                    ni.get(periodMonth)?.end ??
                    assets.get(periodMonth)?.end ??
                    periodMonth;
                const filed =
                    rev.get(periodMonth)?.filed ??
                    ni.get(periodMonth)?.filed ??
                    eps.get(periodMonth)?.filed ??
                    assets.get(periodMonth)?.filed ??
                    '';
                const sharesVal = shares.get(periodMonth)?.val;
                const niVal = ni.get(periodMonth)?.val;
                const epsVal =
                    eps.get(periodMonth)?.val ??
                    (niVal !== undefined && sharesVal !== undefined && sharesVal > 0 ? niVal / sharesVal : undefined);
                return {
                    period: periodEnd,
                    periodEnd,
                    filed,
                    ...(rev.get(periodMonth) ? { revenue: rev.get(periodMonth)!.val } : {}),
                    ...(gp.get(periodMonth) ? { grossProfit: gp.get(periodMonth)!.val } : {}),
                    ...(op.get(periodMonth) ? { operatingIncome: op.get(periodMonth)!.val } : {}),
                    ...(niVal !== undefined ? { netIncome: niVal } : {}),
                    ...(epsVal !== undefined ? { eps: epsVal } : {}),
                    ...(ocfVal !== undefined ? { operatingCashFlow: ocfVal } : {}),
                    ...(capexVal !== undefined ? { capex: -Math.abs(capexVal) } : {}),
                    ...(fcf !== undefined ? { freeCashFlow: fcf } : {}),
                    ...(assets.get(periodMonth) ? { totalAssets: assets.get(periodMonth)!.val } : {}),
                    ...(debt.get(periodMonth) ? { totalDebt: debt.get(periodMonth)!.val } : {}),
                    ...(equity.get(periodMonth) ? { totalEquity: equity.get(periodMonth)!.val } : {}),
                    ...(cash.get(periodMonth) ? { cash: cash.get(periodMonth)!.val } : {}),
                    ...(sharesVal !== undefined ? { shares: sharesVal } : {}),
                    ...(buybacks.get(periodMonth) ? { buybacks: buybacks.get(periodMonth)!.val } : {}),
                };
            })
            .sort((a, b) => (b.periodEnd ?? b.filed).localeCompare(a.periodEnd ?? a.filed))
            .slice(0, isAnnual ? 14 : 48);
        return rows;
    };

    const annual = buildRows(new Set(['10-K', '20-F']), true);
    const quarterly = buildRows(new Set(['10-Q']), false);
    const latest = annual[0] ?? quarterly[0];
    const prior = annual[1] ?? quarterly[1];

    // Prefer TTM sum of 4 standalone 10-Q quarters when quarterly filings are newer than latest 10-K
    const latestAnnualEnd = annual[0]?.periodEnd ?? annual[0]?.filed ?? '';
    const latestQuarterEnd = quarterly[0]?.periodEnd ?? quarterly[0]?.filed ?? '';
    const qWithEps = quarterly.filter((r) => typeof r.eps === 'number' && Number.isFinite(r.eps)).slice(0, 4);
    const ttmQuarterEps =
        qWithEps.length === 4 && latestQuarterEnd > latestAnnualEnd
            ? qWithEps.reduce((s, r) => s + (r.eps ?? 0), 0)
            : null;
    const latestEps = ttmQuarterEps ?? latest?.eps ?? null;

    // Compute trailing 3-year (up to 3 fiscal years) diluted EPS CAGR cleanly from sorted annual 10-K rows
    const epsAnnuals = annual.filter((r) => typeof r.eps === 'number' && Number.isFinite(r.eps) && (r.eps ?? 0) > 0);
    let epsCagr3yPct: number | null = null;
    if (epsAnnuals.length >= 2) {
        const newest = epsAnnuals[0]!;
        const anchorIdx = Math.min(3, epsAnnuals.length - 1);
        const oldest = epsAnnuals[anchorIdx]!;
        const endNew = Date.parse(newest.periodEnd ?? newest.filed);
        const endOld = Date.parse(oldest.periodEnd ?? oldest.filed);
        const yrs =
            Number.isFinite(endNew) && Number.isFinite(endOld) && endNew > endOld
                ? Math.max(0.8, (endNew - endOld) / (365.25 * 86_400_000))
                : anchorIdx;
        if ((oldest.eps ?? 0) > 0 && (newest.eps ?? 0) > 0) {
            epsCagr3yPct = (Math.pow(newest.eps! / oldest.eps!, 1 / yrs) - 1) * 100;
        }
    }

    const ratioPct = (num: number | undefined, den: number | undefined): number | null =>
        num !== undefined && den !== undefined && den !== 0 ? (num / den) * 100 : null;

    const kpis: Record<string, number | null> = {
        revenue: latest?.revenue ?? null,
        netIncome: latest?.netIncome ?? null,
        eps: latestEps,
        epsLatest10K: annual[0]?.eps ?? null,
        epsTtmQuarterly: ttmQuarterEps,
        epsCagr3yPct,
        freeCashFlow: latest?.freeCashFlow ?? null,
        grossMarginPct: ratioPct(latest?.grossProfit, latest?.revenue),
        opMarginPct: ratioPct(latest?.operatingIncome, latest?.revenue),
        netMarginPct: ratioPct(latest?.netIncome, latest?.revenue),
        roePct: ratioPct(latest?.netIncome, latest?.totalEquity),
        revGrowthPct:
            latest?.revenue !== undefined && prior?.revenue !== undefined && prior.revenue !== 0
                ? ((latest.revenue - prior.revenue) / Math.abs(prior.revenue)) * 100
                : null,
        debtToEquity:
            latest?.totalDebt !== undefined && latest?.totalEquity !== undefined && latest.totalEquity !== 0
                ? latest.totalDebt / latest.totalEquity
                : null,
        buybacks: latest?.buybacks ?? null,
    };

    return { ticker, cik, name, annual, quarterly, kpis };
}
