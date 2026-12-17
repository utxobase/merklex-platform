import type { OHLCV } from '../../../core/model/ohlcv';

const GEMINI_API_KEY_STORAGE = 'vela-gemini-api-key-v1';
const GEMINI_MODEL_STORAGE = 'vela-gemini-model-v1';
const MARKET_AI_PACE_STORAGE = 'vela-market-ai-pace-v1';
const STOCKS_AI_BARS_PREFIX = 'vela-stocks-ai-bars-v1:';
const RESEARCH_AI_TICKER_PREFIX = 'vela-research-ai-ticker-v1:';
const RESEARCH_AI_MARKET_KEY = 'vela-research-ai-market-v1';

const GEMINI_ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/models';
const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash';

/** Default continuous Gemini update cadence for stocks & equity research: 1 hour. */
export const DEFAULT_MARKET_AI_PACE_MS = 60 * 60 * 1000;

/** Minimum pacing cooldown between manual Reload clicks (15s) to prevent API spam. */
export const MARKET_AI_RELOAD_COOLDOWN_MS = 15_000;

export const MARKET_AI_PACE_PRESETS = [
    { ms: 30 * 60 * 1000, label: '30m auto' },
    { ms: 60 * 60 * 1000, label: '1h auto' },
    { ms: 2 * 60 * 60 * 1000, label: '2h auto' },
    { ms: 4 * 60 * 60 * 1000, label: '4h auto' },
    { ms: 6 * 60 * 60 * 1000, label: '6h auto' },
    { ms: 0, label: 'Manual' },
] as const;

export interface GeminiQuoteSnapshot {
    ticker: string;
    price: number;
    prevClose?: number;
    change?: number;
    changePct: number;
    volume?: number;
    fiftyTwoWeekHigh?: number;
    fiftyTwoWeekLow?: number;
    marketCap?: string;
    peRatio?: string;
    forwardPe?: string;
    sector?: string;
    industry?: string;
    oneYrTarget?: string;
    dividendYield?: string;
}

export interface GeminiQuantSnapshot {
    sharpeRatio?: number;
    sortinoRatio?: number;
    omegaRatio?: number;
    martinRatio?: number;
    calmarRatio?: number;
    ulcerIndexPct?: number;
    maxDrawdownPct?: number;
    cagrPct?: number;
    annualVolatilityPct?: number;
    var95Pct?: number;
    cvar95Pct?: number;
    beta?: number;
    alphaPct?: number;
    informationRatio?: number;
    roicPct?: number;
    altmanZ?: number;
    piotroskiF?: number;
    evToEbitda?: number;
    pegRatio?: number;
    fcfYieldPct?: number;
    priceToBook?: number;
    priceToSales?: number;
    currentRatio?: number;
    interestCoverage?: number;
    intrinsicValueRange?: string;
    moatRating?: string;
    capitalAllocation?: string;
    investingGrade?: string;
    summary?: string;
    bullThesis?: string[];
    bearThesis?: string[];
    fairValueMid?: number;
    dcfLow?: number;
    dcfHigh?: number;
    historicalAvgPe?: number;
    impliedGrowthPct?: number;
    peerCompare?: string;
    valuationNotes?: string;
    waccPct?: number;
    terminalGrowthPct?: number;
    fcfCagr5yPct?: number;
    dcfBear?: number;
    dcfBase?: number;
    dcfBull?: number;
    dcfSummary?: string;
    ltpiValuationZ?: number;
    ltpiCashflowZ?: number;
    ltpiMacroZ?: number;
    ltpiTechnicalZ?: number;
    ltpiSignalThesis?: string;
    grahamValue?: number;
    lynchFairValue?: number;
    wsaRating?: string;
    wsaThesis?: string;
    shillerCape?: number;
    equityAllocPct?: number;
    marginDebtPct?: number;
    buffettRatioPct?: number;
    tobinQ?: number;
    capToM2Ratio?: number;
}

export interface GeminiResearchSnapshot {
    ticker: string;
    updatedAt: number;
    model: string;
    quote?: GeminiQuoteSnapshot;
    quant?: GeminiQuantSnapshot;
    filings?: {
        cik: string | null;
        name: string;
        filings: Array<{ form: string; filingDate: string; reportDate: string; description: string; url: string }>;
        insiders: Array<{ form: string; filingDate: string; reportDate: string; description: string; url: string }>;
    };
    financials?: {
        cik: string | null;
        name: string;
        annual: Array<Record<string, unknown>>;
        quarterly: Array<Record<string, unknown>>;
        kpis: Record<string, number | null> | null;
    };
    screener?: {
        indices: Array<{ ticker: string; price?: number; changePct?: number }>;
        sectors: Array<{ ticker: string; price?: number; changePct?: number }>;
        equities: Array<{ ticker: string; name: string; price?: number; change?: number; changePct?: number; marketCap?: string }>;
    };
    macro?: {
        yieldCurve: { date: string; yields: Array<{ tenor: string; rate: number }> } | null;
        fred: Array<{ id: string; name: string; date: string; value: number; change: number }>;
        econAsOf: string;
        economicEvents: Array<Record<string, string>>;
        cot: Array<{
            market: string;
            date: string;
            openInterest: number;
            assetMgrLong: number;
            assetMgrShort: number;
            levLong: number;
            levShort: number;
        }>;
    };
    bundle?: Record<string, unknown>;
}

interface StoredBarsCache {
    updatedAt: number;
    model: string;
    bars: OHLCV[];
}

function readStorage(key: string): string {
    try {
        if (typeof localStorage === 'undefined' || typeof localStorage.getItem !== 'function') return '';
        return localStorage.getItem(key) ?? '';
    } catch {
        return '';
    }
}

function writeStorage(key: string, val: string | null): void {
    try {
        if (typeof localStorage === 'undefined') return;
        if (val === null) localStorage.removeItem(key);
        else if (typeof localStorage.setItem === 'function') localStorage.setItem(key, val);
    } catch {
        /* ignore storage quota or unavailable errors */
    }
}

/** Read the saved Gemini Pro API key configured in the AI Assistant panel. */
export function readGeminiKeyForMarket(): string {
    return readStorage(GEMINI_API_KEY_STORAGE).trim();
}

/** Read the saved Gemini model id configured in the AI Assistant panel. */
export function readGeminiModelForMarket(): string {
    return readStorage(GEMINI_MODEL_STORAGE).trim() || DEFAULT_GEMINI_MODEL;
}

/** Read the user's configured AI auto-reload pace time in ms (defaults to 1 hour). */
export function readMarketAiPaceMs(): number {
    const raw = readStorage(MARKET_AI_PACE_STORAGE).trim();
    if (!raw) return DEFAULT_MARKET_AI_PACE_MS;
    const n = Number(raw);
    return Number.isFinite(n) && n >= 0 ? n : DEFAULT_MARKET_AI_PACE_MS;
}

/** Persist the AI auto-reload pace time (`0` disables automatic background timer). */
export function writeMarketAiPaceMs(ms: number): void {
    const safe = Number.isFinite(ms) && ms >= 0 ? Math.floor(ms) : DEFAULT_MARKET_AI_PACE_MS;
    writeStorage(MARKET_AI_PACE_STORAGE, String(safe));
}

export type GeminiTextGenerator = (args: {
    apiKey: string;
    model: string;
    prompt: string;
    systemInstruction: string;
    useGoogleSearch?: boolean;
    signal?: AbortSignal;
}) => Promise<string>;

/** Call Google Gemini `generateContent` with Google Search grounding when available. */
export async function generateGeminiMarketText(args: {
    apiKey: string;
    model?: string;
    prompt: string;
    systemInstruction: string;
    useGoogleSearch?: boolean;
    fetcher?: typeof fetch;
    signal?: AbortSignal;
}): Promise<string> {
    const doFetch = args.fetcher ?? fetch;
    const model = args.model || readGeminiModelForMarket();
    const url = `${GEMINI_ENDPOINT}/${encodeURIComponent(model)}:generateContent`;

    const attempt = async (withSearch: boolean): Promise<Response> =>
        doFetch(url, {
            method: 'POST',
            signal: args.signal,
            headers: {
                'Content-Type': 'application/json',
                'x-goog-api-key': args.apiKey.trim(),
            },
            body: JSON.stringify({
                systemInstruction: { parts: [{ text: args.systemInstruction }] },
                contents: [{ role: 'user', parts: [{ text: args.prompt }] }],
                ...(withSearch ? { tools: [{ google_search: {} }] } : {}),
            }),
        });

    let res = await attempt(args.useGoogleSearch !== false);
    if (!res.ok && args.useGoogleSearch !== false && (res.status === 400 || res.status === 404)) {
        // Retry without grounding tool in case the selected model/endpoint rejects search tools
        res = await attempt(false);
    }

    const json = (await res.json().catch(() => null)) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string; thought?: boolean }> } }>;
        error?: { message?: string };
    } | null;

    if (!res.ok) {
        throw new Error(json?.error?.message || `Gemini HTTP ${res.status}`);
    }

    const parts = json?.candidates?.[0]?.content?.parts ?? [];
    return parts
        .filter((p) => !p.thought && typeof p.text === 'string')
        .map((p) => p.text!)
        .join('')
        .trim();
}

/** Extract the first valid JSON object `{...}` from a Gemini text response. */
export function parseGeminiJsonObject(raw: string): Record<string, unknown> | null {
    const cleaned = raw
        .trim()
        .replace(/^```(?:json)?\s*/i, '')
        .replace(/```\s*$/i, '')
        .trim();
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start < 0 || end <= start) return null;
    try {
        const parsed = JSON.parse(cleaned.slice(start, end + 1)) as unknown;
        return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
            ? (parsed as Record<string, unknown>)
            : null;
    } catch {
        return null;
    }
}

export function readCachedAiBars(ticker: string, tf: string, maxAgeMs: number, now = Date.now()): OHLCV[] | null {
    const raw = readStorage(`${STOCKS_AI_BARS_PREFIX}${ticker.toUpperCase()}:${tf}`);
    if (!raw) return null;
    try {
        const parsed = JSON.parse(raw) as Partial<StoredBarsCache>;
        if (typeof parsed.updatedAt !== 'number' || !Array.isArray(parsed.bars) || parsed.bars.length === 0) return null;
        if (maxAgeMs > 0 && now - parsed.updatedAt >= maxAgeMs) return null;
        return parsed.bars;
    } catch {
        return null;
    }
}

export function writeCachedAiBars(ticker: string, tf: string, model: string, bars: OHLCV[], now = Date.now()): void {
    if (bars.length === 0) return;
    const trimmed = bars.slice(-250);
    const payload: StoredBarsCache = { updatedAt: now, model, bars: trimmed };
    writeStorage(`${STOCKS_AI_BARS_PREFIX}${ticker.toUpperCase()}:${tf}`, JSON.stringify(payload));
}

/** Ask Gemini AI (with web search grounding) for current OHLCV candlesticks at `timeframe` and cache them. */
export async function fetchGeminiStockBars(params: {
    ticker: string;
    timeframe: string;
    limit?: number;
    apiKey?: string;
    model?: string;
    fetcher?: typeof fetch;
    generate?: GeminiTextGenerator;
    force?: boolean;
    paceMs?: number;
    now?: number;
    signal?: AbortSignal;
}): Promise<OHLCV[]> {
    const ticker = params.ticker.trim().toUpperCase();
    const tf = params.timeframe;
    const now = params.now ?? Date.now();
    const paceMs = params.paceMs ?? readMarketAiPaceMs();

    if (!params.force) {
        const cached = readCachedAiBars(ticker, tf, paceMs || DEFAULT_MARKET_AI_PACE_MS, now);
        if (cached) return cached;
    }

    const apiKey = (params.apiKey ?? readGeminiKeyForMarket()).trim();
    if (!apiKey) return [];

    const model = params.model || readGeminiModelForMarket();
    const count = Math.min(180, Math.max(20, params.limit ?? 80));
    const stepDesc =
        tf === 'D'
            ? '1 day'
            : tf === 'W'
              ? '1 week'
              : tf === 'M'
                ? '1 month'
                : `${tf} minutes`;

    const prompt = [
        `Current UTC time: ${new Date(now).toISOString()}.`,
        `Ticker: ${ticker}. Interval: ${stepDesc}. Target bar count: ${count}.`,
        'Use Google Search to ground the exact latest trading price, recent sessions, highs/lows, and volume.',
        'Return ONLY raw JSON matching:',
        '{"bars":[{"time":epoch_ms,"open":number,"high":number,"low":number,"close":number,"volume":number}]}',
        'Ensure bars are sorted ascending by time, strictly continuous without NaN values, and reflect real current pricing.',
    ].join('\n');

    const systemInstruction = 'Return exclusively valid JSON matching the requested schema. No markdown fences or commentary.';
    const raw = params.generate
        ? await params.generate({ apiKey, model, prompt, systemInstruction, useGoogleSearch: true, signal: params.signal })
        : await generateGeminiMarketText({
              apiKey,
              model,
              prompt,
              systemInstruction,
              useGoogleSearch: true,
              fetcher: params.fetcher,
              signal: params.signal,
          });

    const parsed = parseGeminiJsonObject(raw);
    const list = Array.isArray(parsed?.bars) ? parsed.bars : [];
    const byTime = new Map<number, OHLCV>();
    for (const item of list) {
        if (!item || typeof item !== 'object') continue;
        const r = item as Record<string, unknown>;
        const rawTime = typeof r.time === 'number' ? r.time : typeof r.time === 'string' ? Date.parse(r.time) : NaN;
        const time = Number.isFinite(rawTime) ? (rawTime > 1e12 ? rawTime : rawTime * 1000) : NaN;
        const open = Number(r.open);
        const high = Number(r.high);
        const low = Number(r.low);
        const close = Number(r.close);
        const volume = Number(r.volume ?? 0) || 0;
        if (!Number.isFinite(time) || !Number.isFinite(open) || !Number.isFinite(high) || !Number.isFinite(low) || !Number.isFinite(close)) {
            continue;
        }
        byTime.set(time, { time, open, high, low, close, volume });
    }
    const bars = [...byTime.values()].sort((a, b) => a.time - b.time);
    if (bars.length > 0) writeCachedAiBars(ticker, tf, model, bars, now);
    return bars;
}

export function readCachedAiResearch(ticker: string, maxAgeMs: number, now = Date.now()): GeminiResearchSnapshot | null {
    const raw = readStorage(`${RESEARCH_AI_TICKER_PREFIX}${ticker.toUpperCase()}`);
    if (!raw) return null;
    try {
        const parsed = JSON.parse(raw) as Partial<GeminiResearchSnapshot>;
        if (typeof parsed.updatedAt !== 'number' || !parsed.ticker) return null;
        if (maxAgeMs > 0 && now - parsed.updatedAt >= maxAgeMs) return null;
        // Hydrate shared macro/screener if missing on this ticker snapshot
        const mktRaw = readStorage(RESEARCH_AI_MARKET_KEY);
        if (mktRaw) {
            const mkt = JSON.parse(mktRaw) as Pick<GeminiResearchSnapshot, 'screener' | 'macro'>;
            if (!parsed.screener && mkt.screener) parsed.screener = mkt.screener;
            if (!parsed.macro && mkt.macro) parsed.macro = mkt.macro;
        }
        return parsed as GeminiResearchSnapshot;
    } catch {
        return null;
    }
}

export function writeCachedAiResearch(snap: GeminiResearchSnapshot): void {
    writeStorage(`${RESEARCH_AI_TICKER_PREFIX}${snap.ticker.toUpperCase()}`, JSON.stringify(snap));
    if (snap.screener || snap.macro) {
        writeStorage(
            RESEARCH_AI_MARKET_KEY,
            JSON.stringify({ screener: snap.screener, macro: snap.macro, updatedAt: snap.updatedAt }),
        );
    }
}

/**
 * Fetch a full Market & Equity Research snapshot for `ticker` via Gemini AI (with Google Search grounding),
 * covering all 9 panels (Screener, Financials, KPIs, Earnings, Options & IV, Ownership, Filings, Macro, Buzz/News).
 * Cached locally per configurable pace cadence (default 1h).
 */
export async function fetchGeminiResearchSnapshot(params: {
    ticker: string;
    apiKey?: string;
    model?: string;
    fetcher?: typeof fetch;
    generate?: GeminiTextGenerator;
    force?: boolean;
    paceMs?: number;
    now?: number;
    signal?: AbortSignal;
}): Promise<GeminiResearchSnapshot | null> {
    const ticker = params.ticker.trim().toUpperCase();
    const now = params.now ?? Date.now();
    const paceMs = params.paceMs ?? readMarketAiPaceMs();

    if (!params.force) {
        const hit = readCachedAiResearch(ticker, paceMs || DEFAULT_MARKET_AI_PACE_MS, now);
        if (hit) return hit;
    }

    const apiKey = (params.apiKey ?? readGeminiKeyForMarket()).trim();
    if (!apiKey) return null;
    const model = params.model || readGeminiModelForMarket();

    const prompt = [
        `Current UTC time: ${new Date(now).toISOString()}. Active ticker: ${ticker}.`,
        'Use Google Search to gather real, up-to-date equity, fundamentals, analyst estimates, options implied volatility, institutional/insider ownership, SEC filings, macro rates, COT positioning, and breaking ticker news.',
        'Return ONLY valid JSON matching this compact schema:',
        '{',
        '  "quote": {"price":number,"prevClose":number,"change":number,"changePct":number,"marketCap":string,"peRatio":string,"forwardPe":string,"sector":string,"oneYrTarget":string,"dividendYield":string,"fiftyTwoWeekHigh":number,"fiftyTwoWeekLow":number},',
        '  "financials": {"name":string,"annual":[{"period":string,"filed":string,"revenue":number,"grossProfit":number,"operatingIncome":number,"netIncome":number,"eps":number,"freeCashFlow":number,"totalAssets":number,"totalEquity":number,"shares":number,"buybacks":number}],"quarterly":[...same shape...],"kpis":{"revenue":number,"netIncome":number,"eps":number,"freeCashFlow":number,"revGrowthPct":number,"grossMarginPct":number,"opMarginPct":number,"netMarginPct":number,"roePct":number,"debtToEquity":number,"buybacks":number}},',
        '  "earnings": {"analystSummary":string,"meanRating":string,"quarterlyForecast":[{"fiscalEnd":string,"consensusEPSForecast":string,"lowEPSForecast":string,"highEPSForecast":string,"noOfEstimates":string}],"surprises":[{"fiscalQtrEnd":string,"dateReported":string,"eps":string,"consensusForecast":string,"percentageSurprise":string}],"calendar":[{"symbol":string,"name":string,"fiscalQuarterEnding":string,"epsForecast":string,"marketCap":string}]},',
        '  "options": {"lastTrade":string,"calls":[{"strike":number,"lastPrice":number,"bid":number,"ask":number,"volume":number,"openInterest":number,"impliedVolatility":number}],"puts":[{"strike":number,"lastPrice":number,"bid":number,"ask":number,"volume":number,"openInterest":number,"impliedVolatility":number}]},',
        '  "ownership": {"institutionalPct":string,"totalSharesOut":string,"holders":[{"ownerName":string,"sharesHeld":string,"sharesChange":string,"marketValue":string}],"shortInterest":[{"settlementDate":string,"interest":string,"avgDailyShareVolume":string,"daysToCover":string}],"insiders":[{"insider":string,"relation":string,"transactionType":string,"lastDate":string,"sharesTraded":string,"lastPrice":string}]},',
        '  "filings": [{"form":string,"filingDate":string,"reportDate":string,"description":string,"url":string}],',
        '  "screener": {"indices":[{"ticker":string,"price":number,"changePct":number}],"sectors":[{"ticker":string,"price":number,"changePct":number}],"equities":[{"ticker":string,"name":string,"price":number,"changePct":number,"marketCap":string}]},',
        '  "macro": {"yieldCurve":{"date":string,"yields":[{"tenor":string,"rate":number}]},"fred":[{"id":string,"name":string,"date":string,"value":number,"change":number}],"econAsOf":string,"economicEvents":[{"gmt":string,"country":string,"eventName":string,"actual":string,"consensus":string,"previous":string}],"cot":[{"market":string,"date":string,"openInterest":number,"assetMgrLong":number,"assetMgrShort":number,"levLong":number,"levShort":number}]},',
        '  "buzz": {"nextEarnings":string,"news":[{"title":string,"publisher":string,"link":string,"publishedAt":string}],"retailBuzz":[{"rank":number,"ticker":string,"name":string,"mentions":number,"upvotes":number,"rank24hAgo":number}]},',
        '  "quant": {"sharpeRatio":number,"sortinoRatio":number,"omegaRatio":number,"martinRatio":number,"calmarRatio":number,"ulcerIndexPct":number,"maxDrawdownPct":number,"cagrPct":number,"annualVolatilityPct":number,"var95Pct":number,"cvar95Pct":number,"beta":number,"alphaPct":number,"roicPct":number,"altmanZ":number,"piotroskiF":number,"evToEbitda":number,"pegRatio":number,"fcfYieldPct":number,"priceToBook":number,"priceToSales":number,"currentRatio":number,"interestCoverage":number,"fairValueMid":number,"dcfLow":number,"dcfHigh":number,"historicalAvgPe":number,"impliedGrowthPct":number,"peerCompare":string,"valuationNotes":string,"intrinsicValueRange":string,"moatRating":string,"capitalAllocation":string,"investingGrade":string,"summary":string,"bullThesis":[string],"bearThesis":[string]}',
        '}',
    ].join('\n');

    const systemInstruction = 'Respond exclusively with valid JSON matching the requested schema. No markdown fences or prose.';
    const raw = params.generate
        ? await params.generate({ apiKey, model, prompt, systemInstruction, useGoogleSearch: true, signal: params.signal })
        : await generateGeminiMarketText({
              apiKey,
              model,
              prompt,
              systemInstruction,
              useGoogleSearch: true,
              fetcher: params.fetcher,
              signal: params.signal,
          });

    const obj = parseGeminiJsonObject(raw);
    if (!obj) return null;

    const qRaw = obj.quote as Record<string, unknown> | undefined;
    const finRaw = obj.financials as Record<string, unknown> | undefined;
    const earnRaw = obj.earnings as Record<string, unknown> | undefined;
    const optRaw = obj.options as Record<string, unknown> | undefined;
    const ownRaw = obj.ownership as Record<string, unknown> | undefined;
    const filRaw = Array.isArray(obj.filings) ? (obj.filings as Array<Record<string, unknown>>) : [];
    const scrRaw = obj.screener as Record<string, unknown> | undefined;
    const macRaw = obj.macro as Record<string, unknown> | undefined;
    const buzzRaw = obj.buzz as Record<string, unknown> | undefined;
    const quantRaw = obj.quant as Record<string, unknown> | undefined;
    const numOrUndef = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);

    const snap: GeminiResearchSnapshot = {
        ticker,
        updatedAt: now,
        model,
        ...(quantRaw
            ? {
                  quant: {
                      sharpeRatio: numOrUndef(quantRaw.sharpeRatio),
                      sortinoRatio: numOrUndef(quantRaw.sortinoRatio),
                      omegaRatio: numOrUndef(quantRaw.omegaRatio),
                      martinRatio: numOrUndef(quantRaw.martinRatio),
                      calmarRatio: numOrUndef(quantRaw.calmarRatio),
                      ulcerIndexPct: numOrUndef(quantRaw.ulcerIndexPct),
                      maxDrawdownPct: numOrUndef(quantRaw.maxDrawdownPct),
                      cagrPct: numOrUndef(quantRaw.cagrPct),
                      annualVolatilityPct: numOrUndef(quantRaw.annualVolatilityPct),
                      var95Pct: numOrUndef(quantRaw.var95Pct),
                      cvar95Pct: numOrUndef(quantRaw.cvar95Pct),
                      beta: numOrUndef(quantRaw.beta),
                      alphaPct: numOrUndef(quantRaw.alphaPct),
                      informationRatio: numOrUndef(quantRaw.informationRatio),
                      roicPct: numOrUndef(quantRaw.roicPct),
                      altmanZ: numOrUndef(quantRaw.altmanZ),
                      piotroskiF: numOrUndef(quantRaw.piotroskiF),
                      evToEbitda: numOrUndef(quantRaw.evToEbitda),
                      pegRatio: numOrUndef(quantRaw.pegRatio),
                      fcfYieldPct: numOrUndef(quantRaw.fcfYieldPct),
                      priceToBook: numOrUndef(quantRaw.priceToBook),
                      priceToSales: numOrUndef(quantRaw.priceToSales),
                      currentRatio: numOrUndef(quantRaw.currentRatio),
                      interestCoverage: numOrUndef(quantRaw.interestCoverage),
                      intrinsicValueRange: typeof quantRaw.intrinsicValueRange === 'string' ? quantRaw.intrinsicValueRange : undefined,
                      moatRating: typeof quantRaw.moatRating === 'string' ? quantRaw.moatRating : undefined,
                      capitalAllocation: typeof quantRaw.capitalAllocation === 'string' ? quantRaw.capitalAllocation : undefined,
                      investingGrade: typeof quantRaw.investingGrade === 'string' ? quantRaw.investingGrade : undefined,
                      summary: typeof quantRaw.summary === 'string' ? quantRaw.summary : undefined,
                      bullThesis: Array.isArray(quantRaw.bullThesis) ? quantRaw.bullThesis.map(String).filter(Boolean) : undefined,
                      bearThesis: Array.isArray(quantRaw.bearThesis) ? quantRaw.bearThesis.map(String).filter(Boolean) : undefined,
                      fairValueMid: numOrUndef(quantRaw.fairValueMid),
                      dcfLow: numOrUndef(quantRaw.dcfLow),
                      dcfHigh: numOrUndef(quantRaw.dcfHigh),
                      historicalAvgPe: numOrUndef(quantRaw.historicalAvgPe),
                      impliedGrowthPct: numOrUndef(quantRaw.impliedGrowthPct),
                      peerCompare: typeof quantRaw.peerCompare === 'string' ? quantRaw.peerCompare : undefined,
                      valuationNotes: typeof quantRaw.valuationNotes === 'string' ? quantRaw.valuationNotes : undefined,
                      waccPct: numOrUndef(quantRaw.waccPct),
                      terminalGrowthPct: numOrUndef(quantRaw.terminalGrowthPct),
                      fcfCagr5yPct: numOrUndef(quantRaw.fcfCagr5yPct),
                      dcfBear: numOrUndef(quantRaw.dcfBear),
                      dcfBase: numOrUndef(quantRaw.dcfBase),
                      dcfBull: numOrUndef(quantRaw.dcfBull),
                      dcfSummary: typeof quantRaw.dcfSummary === 'string' ? quantRaw.dcfSummary : undefined,
                      ltpiValuationZ: numOrUndef(quantRaw.ltpiValuationZ),
                      ltpiCashflowZ: numOrUndef(quantRaw.ltpiCashflowZ),
                      ltpiMacroZ: numOrUndef(quantRaw.ltpiMacroZ),
                      ltpiTechnicalZ: numOrUndef(quantRaw.ltpiTechnicalZ),
                      ltpiSignalThesis: typeof quantRaw.ltpiSignalThesis === 'string' ? quantRaw.ltpiSignalThesis : undefined,
                      grahamValue: numOrUndef(quantRaw.grahamValue),
                      lynchFairValue: numOrUndef(quantRaw.lynchFairValue),
                      wsaRating: typeof quantRaw.wsaRating === 'string' ? quantRaw.wsaRating : undefined,
                      wsaThesis: typeof quantRaw.wsaThesis === 'string' ? quantRaw.wsaThesis : undefined,
                      shillerCape: numOrUndef(quantRaw.shillerCape),
                      equityAllocPct: numOrUndef(quantRaw.equityAllocPct),
                      marginDebtPct: numOrUndef(quantRaw.marginDebtPct),
                      buffettRatioPct: numOrUndef(quantRaw.buffettRatioPct),
                      tobinQ: numOrUndef(quantRaw.tobinQ),
                      capToM2Ratio: numOrUndef(quantRaw.capToM2Ratio),
                  },
              }
            : {}),
        ...(qRaw && typeof qRaw.price === 'number'
            ? {
                  quote: {
                      ticker,
                      price: Number(qRaw.price),
                      prevClose: typeof qRaw.prevClose === 'number' ? qRaw.prevClose : undefined,
                      change: typeof qRaw.change === 'number' ? qRaw.change : undefined,
                      changePct: Number(qRaw.changePct ?? 0) || 0,
                      marketCap: typeof qRaw.marketCap === 'string' ? qRaw.marketCap : undefined,
                      peRatio: typeof qRaw.peRatio === 'string' ? qRaw.peRatio : undefined,
                      forwardPe: typeof qRaw.forwardPe === 'string' ? qRaw.forwardPe : undefined,
                      sector: typeof qRaw.sector === 'string' ? qRaw.sector : undefined,
                      oneYrTarget: typeof qRaw.oneYrTarget === 'string' ? qRaw.oneYrTarget : undefined,
                      dividendYield: typeof qRaw.dividendYield === 'string' ? qRaw.dividendYield : undefined,
                      fiftyTwoWeekHigh: typeof qRaw.fiftyTwoWeekHigh === 'number' ? qRaw.fiftyTwoWeekHigh : undefined,
                      fiftyTwoWeekLow: typeof qRaw.fiftyTwoWeekLow === 'number' ? qRaw.fiftyTwoWeekLow : undefined,
                  },
              }
            : {}),
        ...(finRaw
            ? {
                  financials: {
                      cik: null,
                      name: String(finRaw.name ?? ticker),
                      annual: Array.isArray(finRaw.annual) ? (finRaw.annual as Array<Record<string, unknown>>) : [],
                      quarterly: Array.isArray(finRaw.quarterly) ? (finRaw.quarterly as Array<Record<string, unknown>>) : [],
                      kpis: (finRaw.kpis && typeof finRaw.kpis === 'object' ? (finRaw.kpis as Record<string, number | null>) : null),
                  },
              }
            : {}),
        ...(filRaw.length > 0
            ? {
                  filings: {
                      cik: null,
                      name: String(finRaw?.name ?? ticker),
                      filings: filRaw.map((f) => ({
                          form: String(f.form ?? ''),
                          filingDate: String(f.filingDate ?? ''),
                          reportDate: String(f.reportDate ?? ''),
                          description: String(f.description ?? ''),
                          url: String(f.url ?? `https://www.sec.gov/edgar/search/#/q=${encodeURIComponent(ticker)}`),
                      })),
                      insiders: [],
                  },
              }
            : {}),
        ...(scrRaw
            ? {
                  screener: {
                      indices: Array.isArray(scrRaw.indices) ? (scrRaw.indices as Array<{ ticker: string; price?: number; changePct?: number }>) : [],
                      sectors: Array.isArray(scrRaw.sectors) ? (scrRaw.sectors as Array<{ ticker: string; price?: number; changePct?: number }>) : [],
                      equities: Array.isArray(scrRaw.equities)
                          ? (scrRaw.equities as Array<{ ticker: string; name: string; price?: number; changePct?: number; marketCap?: string }>)
                          : [],
                  },
              }
            : {}),
        ...(macRaw
            ? {
                  macro: {
                      yieldCurve:
                          macRaw.yieldCurve && typeof macRaw.yieldCurve === 'object'
                              ? (macRaw.yieldCurve as { date: string; yields: Array<{ tenor: string; rate: number }> })
                              : null,
                      fred: Array.isArray(macRaw.fred)
                          ? (macRaw.fred as Array<{ id: string; name: string; date: string; value: number; change: number }>)
                          : [],
                      econAsOf: String(macRaw.econAsOf ?? ''),
                      economicEvents: Array.isArray(macRaw.economicEvents)
                          ? (macRaw.economicEvents as Array<Record<string, string>>)
                          : [],
                      cot: Array.isArray(macRaw.cot)
                          ? (macRaw.cot as Array<{
                                market: string;
                                date: string;
                                openInterest: number;
                                assetMgrLong: number;
                                assetMgrShort: number;
                                levLong: number;
                                levShort: number;
                            }>)
                          : [],
                  },
              }
            : {}),
        bundle: {
            ticker,
            source: 'gemini-ai',
            ...(earnRaw?.analystSummary
                ? {
                      analystRatings: {
                          meanRatingType: String(earnRaw.meanRating ?? 'AI Consensus'),
                          ratingsSummary: String(earnRaw.analystSummary),
                      },
                  }
                : {}),
            ...(Array.isArray(earnRaw?.quarterlyForecast)
                ? { earningsForecast: { quarterlyForecast: { rows: earnRaw.quarterlyForecast } } }
                : {}),
            ...(Array.isArray(earnRaw?.surprises)
                ? { earningsSurprise: { earningsSurpriseTable: { rows: earnRaw.surprises } } }
                : {}),
            ...(Array.isArray(earnRaw?.calendar) ? { earningsCalendar: earnRaw.calendar } : {}),
            ...(optRaw
                ? {
                      options: {
                          optionChain: {
                              result: [
                                  {
                                      options: [
                                          {
                                              calls: Array.isArray(optRaw.calls) ? optRaw.calls : [],
                                              puts: Array.isArray(optRaw.puts) ? optRaw.puts : [],
                                          },
                                      ],
                                  },
                              ],
                          },
                      },
                  }
                : {}),
            ...(ownRaw
                ? {
                      institutional: {
                          ownershipSummary: {
                              ...(ownRaw.institutionalPct
                                  ? { SharesOutstandingPCT: { label: 'Institutional Ownership', value: String(ownRaw.institutionalPct) } }
                                  : {}),
                              ...(ownRaw.totalSharesOut
                                  ? { ShareoutstandingTotal: { label: 'Total Shares', value: String(ownRaw.totalSharesOut) } }
                                  : {}),
                          },
                          holdingsTransactions: { table: { rows: Array.isArray(ownRaw.holders) ? ownRaw.holders : [] } },
                      },
                      ...(Array.isArray(ownRaw.shortInterest)
                          ? { shortInterest: { shortInterestTable: { rows: ownRaw.shortInterest } } }
                          : {}),
                      ...(Array.isArray(ownRaw.insiders)
                          ? { insiders: { transactionTable: { rows: ownRaw.insiders } } }
                          : {}),
                  }
                : {}),
            ...(Array.isArray(buzzRaw?.news) ? { news: buzzRaw.news } : {}),
            ...(Array.isArray(buzzRaw?.retailBuzz) ? { buzz: buzzRaw.retailBuzz } : {}),
            ...(buzzRaw?.nextEarnings
                ? { summary: { quoteSummary: { result: [{ calendarEvents: { earnings: { earningsDate: [{ fmt: String(buzzRaw.nextEarnings) }] } } }] } } }
                : {}),
        },
    };

    writeCachedAiResearch(snap);
    return snap;
}

/**
 * Targeted Gemini AI gap-fill for missing quote/KPI/valuation fields when REST or partial cache
 * omitted fields (e.g. P/E TTM, Forward P/E, PEG Ratio, Free Cash Flow, 52W Range, Valuation Addons).
 */
export async function fetchGeminiGapFill(params: {
    ticker: string;
    missingFields: readonly string[];
    currentPrice?: number;
    apiKey?: string;
    model?: string;
    fetcher?: typeof fetch;
    generate?: GeminiTextGenerator;
    now?: number;
    signal?: AbortSignal;
}): Promise<Record<string, unknown> | null> {
    const ticker = params.ticker.trim().toUpperCase();
    const apiKey = (params.apiKey ?? readGeminiKeyForMarket()).trim();
    if (!apiKey || params.missingFields.length === 0) return null;
    const now = params.now ?? Date.now();
    const model = params.model || readGeminiModelForMarket();

    const prompt = [
        `Current UTC time: ${new Date(now).toISOString()}. Ticker: ${ticker}${params.currentPrice ? ` (Spot $${params.currentPrice.toFixed(2)})` : ''}.`,
        `Use Google Search to fill ONLY these missing financial & valuation fields accurately: ${params.missingFields.join(', ')}.`,
        'Return ONLY valid flat JSON with numeric values (USD in full dollars for money, percent numbers like 2.5 for 2.5%, ratios as numbers):',
        '{"peRatio":number,"forwardPe":number,"pegRatio":number,"freeCashFlow":number,"fcfYieldPct":number,"fiftyTwoWeekHigh":number,"fiftyTwoWeekLow":number,"dividendYieldPct":number,"evToEbitda":number,"beta":number,"alphaPct":number,"fairValueMid":number,"dcfLow":number,"dcfHigh":number,"waccPct":number,"terminalGrowthPct":number,"fcfCagr5yPct":number,"dcfBear":number,"dcfBase":number,"dcfBull":number,"dcfSummary":string,"ltpiValuationZ":number,"ltpiCashflowZ":number,"ltpiMacroZ":number,"ltpiTechnicalZ":number,"ltpiSignalThesis":string,"grahamValue":number,"lynchFairValue":number,"wsaRating":string,"wsaThesis":string,"shillerCape":number,"equityAllocPct":number,"marginDebtPct":number,"buffettRatioPct":number,"tobinQ":number,"capToM2Ratio":number,"historicalAvgPe":number,"impliedGrowthPct":number,"intrinsicValueRange":string,"moatRating":string,"investingGrade":string,"peerCompare":string,"valuationNotes":string,"bullThesis":[string],"bearThesis":[string]}',
    ].join('\n');

    const systemInstruction = 'Respond exclusively with valid JSON matching the requested schema. No markdown fences or prose.';
    const raw = params.generate
        ? await params.generate({ apiKey, model, prompt, systemInstruction, useGoogleSearch: true, signal: params.signal })
        : await generateGeminiMarketText({
              apiKey,
              model,
              prompt,
              systemInstruction,
              useGoogleSearch: true,
              fetcher: params.fetcher,
              signal: params.signal,
          });
    return parseGeminiJsonObject(raw);
}

/**
 * Fetch dedicated real-time Gemini AI DCF & Investor LTPI (Valuation, Cashflow, Macro, Technical Z-scores)
 * signal synthesis for a ticker with live search grounding.
 */
export async function fetchGeminiLtpiDcfSnapshot(params: {
    ticker: string;
    currentPrice?: number;
    apiKey?: string;
    model?: string;
    fetcher?: typeof fetch;
    generate?: GeminiTextGenerator;
    now?: number;
    signal?: AbortSignal;
}): Promise<Record<string, unknown> | null> {
    const ticker = params.ticker.trim().toUpperCase();
    const apiKey = (params.apiKey ?? readGeminiKeyForMarket()).trim();
    if (!apiKey) return null;
    const now = params.now ?? Date.now();
    const model = params.model || readGeminiModelForMarket();

    const prompt = [
        `Current UTC time: ${new Date(now).toISOString()}. Ticker: ${ticker}${params.currentPrice ? ` (Live spot $${params.currentPrice.toFixed(2)})` : ''}.`,
        'Use Google Search for real-time fundamentals, macro yields, and technical momentum.',
        'Compute institutional 5Y Discounted Cash Flow (DCF) assumptions AND Investor LTPI segment Z-scores in [-3.0, +3.0] (+ve = favorable bullish/undervalued setup, -ve = bearish/overheated).',
        'Return ONLY valid flat JSON:',
        '{"waccPct":number,"terminalGrowthPct":number,"fcfCagr5yPct":number,"dcfBear":number,"dcfBase":number,"dcfBull":number,"dcfSummary":string,"fairValueMid":number,"ltpiValuationZ":number,"ltpiCashflowZ":number,"ltpiMacroZ":number,"ltpiTechnicalZ":number,"ltpiSignalThesis":string}',
    ].join('\n');

    const systemInstruction = 'Respond exclusively with valid JSON matching the schema. No markdown fences or extra commentary.';
    const raw = params.generate
        ? await params.generate({ apiKey, model, prompt, systemInstruction, useGoogleSearch: true, signal: params.signal })
        : await generateGeminiMarketText({
              apiKey,
              model,
              prompt,
              systemInstruction,
              useGoogleSearch: true,
              fetcher: params.fetcher,
              signal: params.signal,
          });
    return parseGeminiJsonObject(raw);
}
