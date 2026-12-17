// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

(globalThis as { CSS?: unknown }).CSS ??= { escape: (v: string) => v };
(globalThis as { ResizeObserver?: unknown }).ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
};

import { VelaWorkspace } from '../src/workspace/VelaWorkspace';
import { MarketResearchDialog } from '../src/widget/market-research-dialog';
import {
    StocksProvider,
    allocateRoundedPercentages,
    computeDcfAnalysis,
    computeFundamentalQualityMetrics,
    computeLtpiDashboard,
    computeQuantRiskMetrics,
    computeValuationModel,
    computeWallStreetAnalysis,
    decodeYahooPricingData,
    evaluateZoneForwardReturns,
    fetchGeminiGapFill,
    readCloudConnectionConfig,
    readMarketAiPaceMs,
    writeCloudConnectionConfig,
} from '../src/data/providers/stocks';
import { BinanceProvider } from '../src/data/providers/binance';

beforeAll(() => {
    Element.prototype.animate ??= (() => ({ cancel() {}, finish() {}, addEventListener() {} })) as unknown as Element['animate'];
});

const mem = new Map<string, string>();
Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
        getItem: (k: string) => mem.get(k) ?? null,
        setItem: (k: string, v: string) => {
            mem.set(k, v);
        },
        removeItem: (k: string) => {
            mem.delete(k);
        },
        clear: () => {
            mem.clear();
        },
    },
});

const disposers: Array<() => void> = [];
afterEach(() => {
    for (const off of disposers.splice(0)) off();
    mem.clear();
    document.body.replaceChildren();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
});

const settled = (ms = 40): Promise<void> => new Promise((r) => setTimeout(r, ms));

describe('Bottombar market research drawers and US Stocks in Coins section', () => {
    it('loads US stocks & ETFs with logos, decodes Yahoo WS ticks, switches lower timeframes smoothly, and streams bars', async () => {
        let barsCalls = 0;
        const fakeFetch: typeof fetch = async (input) => {
            const url = String(input);
            if (url.includes('/market/stocks/universe')) {
                return new Response(
                    JSON.stringify({ stocks: [{ ticker: 'PLTR', description: 'Palantir', exchange: 'NASDAQ' }] }),
                    { status: 200 },
                );
            }
            if (url.includes('/market/stocks/bars')) {
                barsCalls += 1;
                const parsed = new URL(url, 'http://localhost');
                const tf = parsed.searchParams.get('tf') ?? 'D';
                const step = tf === '1' ? 60_000 : tf === '5' ? 300_000 : 86_400_000;
                return new Response(
                    JSON.stringify({
                        bars: [
                            { time: 1_700_000_000_000, open: 220, high: 225, low: 219, close: 224, volume: 12_000_000 },
                            { time: 1_700_000_000_000 + step, open: 224, high: 230, low: 223, close: 229, volume: 14_000_000 },
                        ],
                    }),
                    { status: 200 },
                );
            }
            return new Response('{}', { status: 404 });
        };

        const decoded = decodeYahooPricingData('CgROVkRBFSkcAEMY8I6DpMtoKgNOTVMwCDgARVN+rL9lAADgv9gBBPUCAADg');
        expect(decoded).not.toBeNull();
        expect(decoded!.id).toBe('NVDA');
        expect(decoded!.price).toBeCloseTo(128.11, 2);
        expect(decoded!.timeMs).toBe(1796810499000);

        class FakeWebSocket {
            readyState = 1;
            listeners = new Map<string, Array<(ev: unknown) => void>>();
            sent: string[] = [];
            constructor(public readonly url: string) {
                FakeWebSocket.last = this;
                setTimeout(() => this.emit('open', {}), 0);
            }
            static last: FakeWebSocket | null = null;
            addEventListener(type: string, fn: (ev: unknown) => void) {
                const arr = this.listeners.get(type) ?? [];
                arr.push(fn);
                this.listeners.set(type, arr);
            }
            send(msg: string) {
                this.sent.push(msg);
            }
            close() {
                this.readyState = 3;
            }
            emit(type: string, ev: unknown) {
                for (const fn of this.listeners.get(type) ?? []) fn(ev);
            }
        }
        vi.stubGlobal('WebSocket', FakeWebSocket as unknown as typeof WebSocket);

        writeCloudConnectionConfig({ url: 'https://api.gloom.sh', token: 'test-token' });
        expect(readCloudConnectionConfig()).toEqual({ url: 'https://api.gloom.sh', token: 'test-token' });

        const provider = new StocksProvider({ apiBase: '/api', fetcher: fakeFetch });
        expect(provider.info().supportedTimeframes).toContain('1');
        expect(provider.info().supportedTimeframes).toContain('5');
        expect(provider.info().supportedTimeframes).toContain('15');
        expect(provider.resolveSymbolIcon({ ticker: 'AAPL', type: 'stock' })).toBe('/api/market/stocks/logo?ticker=AAPL');
        expect(provider.resolveSymbolIcon({ ticker: 'SPY', type: 'fund' })).toBe('/api/market/stocks/logo?ticker=SPY');
        expect(provider.resolveSymbolIcon({ ticker: 'SPX', type: 'index' })).toBeUndefined();

        const symbols = await provider.listSymbols();
        expect(symbols.some((s) => s.ticker === 'AAPL' && s.type === 'stock')).toBe(true);
        expect(symbols.some((s) => s.ticker === 'SPY' && s.type === 'fund')).toBe(true);
        expect(symbols.some((s) => s.ticker === 'SPX' && s.type === 'index')).toBe(true);

        const bars1m = await provider.getBars('NASDAQ:NVDA', '1m', { limit: 10 });
        const bars5m = await provider.getBars('NASDAQ:NVDA', '5', { limit: 10 });
        const bars1mCached = await provider.getBars('NASDAQ:NVDA', '1', { limit: 10 });
        expect(bars1m).toHaveLength(2);
        expect(bars5m).toHaveLength(2);
        expect(bars1mCached).toHaveLength(2);
        expect(bars1m[1]!.time - bars1m[0]!.time).toBe(60_000);
        expect(bars5m[1]!.time - bars5m[0]!.time).toBe(300_000);
        expect(barsCalls).toBe(2);

        const bars = await provider.getBars('NASDAQ:NVDA', 'D', { limit: 10 });
        expect(bars).toHaveLength(2);
        expect(bars[1]!.close).toBe(229);

        const streamed: number[] = [];
        const unsub = provider.subscribe('NASDAQ:NVDA', 'D', (b) => streamed.push(b.close));
        await settled(10);
        FakeWebSocket.last!.emit('message', { data: 'CgROVkRBFSkcAEMY8I6DpMtoKgNOTVMwCDgARVN+rL9lAADgv9gBBPUCAADg' });
        expect(streamed.length).toBe(1);
        expect(streamed[0]).toBeCloseTo(128.11, 2);
        unsub();
        writeCloudConnectionConfig(null);
    });

    it('renders bottombar research pills with hover magnification, stocks in SymbolPicker, and live market drawers', async () => {
        const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
            const url = String(input);
            if (url.includes('/market/stocks/universe')) {
                return new Response(JSON.stringify({ stocks: [{ ticker: 'AAPL', description: 'Apple Inc.', exchange: 'NASDAQ' }] }), { status: 200 });
            }
            if (url.includes('/market/stocks/bars')) {
                return new Response(
                    JSON.stringify({
                        bars: [{ time: 1_700_000_000_000, open: 200, high: 205, low: 199, close: 204, volume: 100_000 }],
                    }),
                    { status: 200 },
                );
            }
            if (url.includes('/market/stocks/quote')) {
                return new Response(JSON.stringify({ ticker: 'AAPL', price: 232.5, changePct: 1.42, volume: 42_000_000, marketCap: '$3.52T', peRatio: '32.4' }), { status: 200 });
            }
            if (url.includes('/market/research/macro')) {
                return new Response(
                    JSON.stringify({
                        source: 'treasury+fred+nasdaq+cftc',
                        yieldCurve: { date: '12/08/2026', yields: [{ tenor: '10 Yr', rate: 4.22 }] },
                        fred: [{ id: 'FEDFUNDS', name: 'Fed Funds Effective (FEDFUNDS)', date: '2026-11-01', value: 4.33, change: -0.25 }],
                        econAsOf: 'Wed, Dec 9, 2026',
                        economicEvents: [{ gmt: '13:30', country: 'US', eventName: 'US CPI YoY', actual: '2.7%', consensus: '2.7%', previous: '2.6%' }],
                        cot: [{ market: 'E-MINI S&P 500', date: '2026-12-01', openInterest: 2100000, assetMgrLong: 900000, assetMgrShort: 410000, levLong: 220000, levShort: 310000 }],
                    }),
                    { status: 200 },
                );
            }
            if (url.includes('/market/research/filings')) {
                return new Response(
                    JSON.stringify({
                        ticker: 'AAPL',
                        cik: '0000320193',
                        name: 'Apple Inc.',
                        filings: [
                            {
                                form: '10-K',
                                filingDate: '2026-11-01',
                                reportDate: '2026-09-30',
                                description: 'Annual Report',
                                url: 'https://www.sec.gov/Archives/edgar/data/320193/aapl.htm',
                            },
                        ],
                        insiders: [
                            {
                                form: '4',
                                filingDate: '2026-10-15',
                                reportDate: '2026-10-14',
                                description: 'Insider Form 4',
                                url: 'https://www.sec.gov/Archives/edgar/data/320193/form4.xml',
                            },
                        ],
                    }),
                    { status: 200 },
                );
            }
            if (url.includes('/market/research/financials')) {
                return new Response(
                    JSON.stringify({
                        ticker: 'AAPL',
                        cik: '0000320193',
                        name: 'Apple Inc.',
                        annual: [
                            {
                                period: '2026-FY',
                                filed: '2026-11-01',
                                revenue: 410_000_000_000,
                                grossProfit: 190_000_000_000,
                                operatingIncome: 130_000_000_000,
                                netIncome: 105_000_000_000,
                                eps: 6.85,
                                freeCashFlow: 112_000_000_000,
                                totalAssets: 360_000_000_000,
                                totalEquity: 65_000_000_000,
                                shares: 15_200_000_000,
                                buybacks: 88_000_000_000,
                            },
                        ],
                        quarterly: [],
                        kpis: {
                            revenue: 410_000_000_000,
                            netIncome: 105_000_000_000,
                            eps: 6.85,
                            freeCashFlow: 112_000_000_000,
                            revGrowthPct: 5.1,
                            grossMarginPct: 46.3,
                            opMarginPct: 31.7,
                            netMarginPct: 25.6,
                            roePct: 161.5,
                            debtToEquity: 1.45,
                            buybacks: 88_000_000_000,
                        },
                    }),
                    { status: 200 },
                );
            }
            if (url.includes('/market/research/bundle')) {
                return new Response(
                    JSON.stringify({
                        ticker: 'AAPL',
                        source: 'free-public-apis',
                        news: [{ title: 'Apple Launches Next-Gen Silicon', publisher: 'Reuters', link: 'https://example.com', publishedAt: '2026-12-09T10:00:00Z' }],
                        buzz: [{ rank: 2, ticker: 'AAPL', name: 'Apple', mentions: 412, upvotes: 4200, rank24hAgo: 4 }],
                    }),
                    { status: 200 },
                );
            }
            return new Response('{}', { status: 200 });
        });
        vi.stubGlobal('fetch', fetchMock);

        const host = document.createElement('div');
        document.body.append(host);
        const ws = new VelaWorkspace(host, {
            layout: '1',
            layoutMode: 'desktop',
            symbol: 'NASDAQ:AAPL',
            volume: false,
            pineEditor: false,
            data: [{ time: 1_700_000_000_000, open: 200, high: 205, low: 199, close: 204, volume: 10 }],
            providers: {
                stocks: () => new StocksProvider({ fetcher: fetchMock as unknown as typeof fetch, wsUrl: null }),
                binance: () => new BinanceProvider(),
            },
        });
        disposers.push(() => ws.destroy());
        await ws.cells()[0]!.chart.ready();
        await settled();

        const root = host.querySelector<HTMLElement>('.vela-workspace')!;

        // 0. Bottombar research pills stay hidden outside Bloomberg terminal mode
        const toolsStrip = root.querySelector<HTMLElement>('.vela-bb-tools')!;
        const spacerEl = root.querySelector<HTMLElement>('.vela-bb-spacer')!;
        expect(getComputedStyle(toolsStrip).display).toBe('none');
        expect(getComputedStyle(spacerEl).display).not.toBe('none');

        // 1. Stocks appear inside SymbolPicker Coins dialog under Stocks tab with logo img elements
        root.querySelector<HTMLButtonElement>('.vela-widget-symbol')!.click();
        await settled();
        const stocksTab = [...root.querySelectorAll<HTMLButtonElement>('.vela-sp-tabs [data-slot="tabs-trigger"]')].find((b) =>
            b.textContent?.includes('Stocks'),
        )!;
        expect(stocksTab).not.toBeNull();
        stocksTab.click();
        await settled();
        const stockRows = [...root.querySelectorAll<HTMLElement>('.vela-sp-row')].map((r) => r.dataset.ticker);
        expect(stockRows).toContain('AAPL');
        expect(stockRows).toContain('MSFT');
        expect(stockRows).toContain('NVDA');
        const aaplLogoImg = root.querySelector<HTMLImageElement>('.vela-sp-row[data-ticker="AAPL"] .vela-sp-avatar img');
        expect(aaplLogoImg?.src).toContain('/api/market/stocks/logo?ticker=AAPL');
        root.querySelector<HTMLButtonElement>('.vela-sp-close')!.click();
        await settled();

        // 2. Switch into Bloomberg Terminal easter egg -> bottombar research strip appears with Bloomberg style
        ws.setTheme('bloomberg');
        await settled();
        expect(root.dataset.velaTerminalStyle).toBe('bloomberg');
        expect(toolsStrip.hidden).toBe(false);
        expect(getComputedStyle(toolsStrip).display).not.toBe('none');
        expect(spacerEl.hidden).toBe(true);
        expect(getComputedStyle(spacerEl).display).toBe('none');

        const bottomTools = [...root.querySelectorAll<HTMLButtonElement>('.vela-bb-tool')];
        expect(bottomTools.map((b) => b.dataset.researchTool)).toEqual([
            'screener',
            'financials',
            'kpis',
            'quant',
            'valuation',
            'ltpi',
            'wsa',
            'earnings',
            'options',
            'ownership',
            'filings',
            'macro',
            'buzz',
        ]);

        // 3. Clicking Filings opens MarketResearchDialog on Filings tab with SEC EDGAR data
        bottomTools.find((b) => b.dataset.researchTool === 'filings')!.click();
        await settled(80);
        const mrDialog = root.querySelector<HTMLElement>('.vela-mr-dialog')!;
        expect(mrDialog).not.toBeNull();
        expect(mrDialog.textContent).toContain('10-K');
        expect(mrDialog.textContent).toContain('Annual Report');

        const mrTab = (name: string) =>
            [...mrDialog.querySelectorAll<HTMLButtonElement>('.vela-mr-tabs [data-slot="tabs-trigger"]')].find((b) =>
                b.textContent?.includes(name),
            )!;
        mrTab('Financials').click();
        await settled();
        expect(mrDialog.textContent).toContain('$410.00B');

        mrTab('KPIs').click();
        await settled();
        expect(mrDialog.textContent).toContain('46.3%');
        expect(mrDialog.textContent).toContain('$3.52T');

        mrTab('Ownership').click();
        await settled();
        expect(mrDialog.textContent).toContain('Insider Form 4');

        mrTab('Macro').click();
        await settled();
        expect(mrDialog.textContent).toContain('FEDFUNDS');
        expect(mrDialog.textContent).toContain('E-MINI S&P 500');

        mrTab('Buzz').click();
        await settled();
        expect(mrDialog.textContent).toContain('Apple Launches Next-Gen Silicon');

        // Click Screener -> Chart switches active symbol
        mrTab('Screener').click();
        await settled();
        const chartBtns = mrDialog.querySelectorAll<HTMLButtonElement>('.vela-mr-table .vela-mr-btn');
        expect(chartBtns.length).toBeGreaterThan(5);
        chartBtns[1]!.click(); // MSFT
        await settled();
        expect(ws.cells()[0]!.symbol).toBe('NASDAQ:MSFT');
    });

    it('updates stocks OHLCV and all MarketResearchDialog data via Gemini AI 1h pace & reload cooldown without REST APIs', async () => {
        const generateGemini = vi.fn(async ({ prompt }: { prompt: string }) => {
            if (prompt.includes('Interval:')) {
                return JSON.stringify({
                    bars: [
                        { time: 1_700_000_000_000, open: 350, high: 355, low: 348, close: 354, volume: 1_000_000 },
                        { time: 1_700_086_400_000, open: 354, high: 360, low: 352, close: 359, volume: 1_200_000 },
                    ],
                });
            }
            return JSON.stringify({
                quote: { price: 359.25, prevClose: 354.0, change: 5.25, changePct: 1.48, marketCap: '$5.30T', peRatio: '33.1', sector: 'Technology' },
                financials: {
                    name: 'Apple Inc.',
                    annual: [{ period: '2026-FY', filed: '2026-11-01', revenue: 430_000_000_000, netIncome: 118_000_000_000, eps: 7.4, freeCashFlow: 125_000_000_000, totalAssets: 380_000_000_000, totalEquity: 72_000_000_000 }],
                    quarterly: [],
                    kpis: { revenue: 430_000_000_000, netIncome: 118_000_000_000, eps: 7.4, freeCashFlow: 125_000_000_000, grossMarginPct: 47.5, opMarginPct: 33.1, netMarginPct: 27.4 },
                },
                screener: {
                    indices: [{ ticker: 'SPY', price: 612.5, changePct: 0.42 }],
                    sectors: [{ ticker: 'XLK', price: 245.1, changePct: 0.85 }],
                    equities: [{ ticker: 'AAPL', name: 'Apple Inc.', price: 359.25, changePct: 1.48, marketCap: '$5.30T' }],
                },
                macro: {
                    yieldCurve: { date: '2026-12-09', yields: [{ tenor: '10 Yr', rate: 4.19 }] },
                    fred: [{ id: 'FEDFUNDS', name: 'Fed Funds', date: '2026-12-09', value: 4.33, change: 0 }],
                    econAsOf: 'Dec 9, 2026',
                    economicEvents: [{ gmt: '14:00', country: 'US', eventName: 'FOMC Minutes', actual: '—', consensus: '—', previous: '—' }],
                    cot: [],
                },
                buzz: { nextEarnings: '2027-01-29', news: [{ title: 'AI Supercycle Drives Record Quarter', publisher: 'Gemini Grounded', link: 'https://example.com', publishedAt: '2026-12-09T10:00:00Z' }], retailBuzz: [] },
                quant: {
                    sharpeRatio: 1.62,
                    sortinoRatio: 2.34,
                    omegaRatio: 1.48,
                    martinRatio: 2.85,
                    calmarRatio: 1.91,
                    roicPct: 54.2,
                    altmanZ: 8.4,
                    piotroskiF: 8,
                    evToEbitda: 24.5,
                    pegRatio: 2.1,
                    intrinsicValueRange: '$345 - $385',
                    moatRating: 'Wide',
                    capitalAllocation: 'Exemplary',
                    investingGrade: 'Accumulate',
                    summary: 'Installed ecosystem base drives durable high-ROIC FCF compounding.',
                    bullThesis: ['Services margin expansion above 74%', 'Edge AI silicon upgrade cycle'],
                    bearThesis: ['Multiple compression at 33x P/E', 'Regulatory App Store fee pressure'],
                },
            });
        });

        // 0. Pure quantitative risk computation verifies Sharpe, Sortino, Omega, Martin, and Ulcer Index
        const synthBars = Array.from({ length: 60 }, (_, i) => ({
            time: 1_700_000_000_000 + i * 86_400_000,
            open: 100 + i * 0.4,
            high: 101 + i * 0.4,
            low: 99 + i * 0.4,
            close: 100 + i * 0.5 + (i % 5 === 0 ? -1.5 : 0.4),
            volume: 1_000_000,
        }));
        const quantStats = computeQuantRiskMetrics(synthBars, 4.3);
        expect(quantStats.sharpeRatio).not.toBeNull();
        expect(quantStats.sortinoRatio).not.toBeNull();
        expect(quantStats.omegaRatio).toBeGreaterThan(1);
        expect(quantStats.martinRatio).not.toBeNull();
        expect(quantStats.ulcerIndexPct).toBeGreaterThan(0);

        // 1. StocksProvider reads Gemini bars cleanly and caches for 1h without any HTTP fetcher
        const provider = new StocksProvider({ geminiApiKey: 'AIza-test-pro-key', wsUrl: null, generateGemini });
        const b1 = await provider.getBars('NASDAQ:AAPL', 'D', { limit: 50 });
        const b2 = await provider.getBars('NASDAQ:AAPL', 'D', { limit: 50 });
        expect(b1).toHaveLength(2);
        expect(b1[1]!.close).toBe(359);
        expect(b2[1]!.close).toBe(359);
        expect(generateGemini).toHaveBeenCalledTimes(1);

        // 2. MarketResearchDialog populates directly from Gemini AI, exposes Pace selector (1h default) & Reload with cooldown
        const host = document.createElement('div');
        document.body.append(host);
        const dialog = new MarketResearchDialog({
            host,
            activeSymbol: () => 'NASDAQ:AAPL',
            geminiApiKey: 'AIza-test-pro-key',
            generateGemini,
            reloadCooldownMs: 15_000,
        });
        disposers.push(() => dialog.destroy());

        dialog.open('quant');
        await settled(50);
        const dlgEl = host.querySelector<HTMLElement>('.vela-mr-dialog')!;
        expect(dlgEl.textContent).toContain('1.62');
        expect(dlgEl.textContent).toContain('2.34');
        expect(dlgEl.textContent).toContain('1.48');
        expect(dlgEl.textContent).toContain('2.85');
        expect(dlgEl.textContent).toContain('Wide');
        expect(dlgEl.textContent).toContain('$345 - $385');
        expect(dlgEl.textContent).toContain('Services margin expansion above 74%');

        const finTab = [...dlgEl.querySelectorAll<HTMLButtonElement>('.vela-mr-tabs [data-slot="tabs-trigger"]')].find((b) =>
            b.textContent?.includes('Financials'),
        )!;
        finTab.click();
        await settled();
        expect(dlgEl.textContent).toContain('$430.00B');
        expect(dlgEl.querySelector('.vela-mr-ai-status')!.textContent).toContain('Gemini AI');

        const paceSelect = dlgEl.querySelector<HTMLSelectElement>('.vela-mr-pace')!;
        expect(paceSelect.value).toBe('3600000'); // 1h auto default
        paceSelect.value = '7200000';
        paceSelect.dispatchEvent(new Event('change'));
        expect(readMarketAiPaceMs()).toBe(7_200_000);

        const reloadBtn = dlgEl.querySelector<HTMLButtonElement>('.vela-mr-reload-btn')!;
        const callsBeforeReload = generateGemini.mock.calls.length;
        reloadBtn.click();
        await settled(50);
        expect(generateGemini.mock.calls.length).toBeGreaterThan(callsBeforeReload);
        expect(reloadBtn.disabled).toBe(true);
        expect(reloadBtn.textContent).toContain('s)');
    });

    it('computes Stock Valuation Graph across US stocks & indices, formats KPIs, and gap-fills missing metrics via Gemini AI', async () => {
        const bars = Array.from({ length: 40 }, (_, i) => ({
            time: 1_700_000_000_000 + i * 86_400_000,
            open: 100 + i * 0.6,
            high: 104 + i * 0.6,
            low: 96 + i * 0.6,
            close: 100 + i * 0.7 + (i % 4 === 0 ? -2 : 0.8),
            volume: 5_000_000,
        }));
        const valModel = computeValuationModel(bars, { ticker: 'NVDA', currentPrice: 127.99, aiFairMid: 150 });
        expect(valModel).not.toBeNull();
        expect(valModel!.points).toHaveLength(40);
        expect(valModel!.hybridFairValue).toBeGreaterThan(120);
        expect(valModel!.points[0]!.upper2s).toBeGreaterThan(valModel!.points[0]!.lower2s);

        const gapRes = await fetchGeminiGapFill({
            ticker: 'NVDA',
            missingFields: ['pegRatio', 'fcfYieldPct'],
            currentPrice: 127.99,
            apiKey: 'AIza-gap-key',
            generate: async () => JSON.stringify({ pegRatio: 1.42, fcfYieldPct: 2.15 }),
        });
        expect(gapRes?.pegRatio).toBe(1.42);
        expect(gapRes?.fcfYieldPct).toBe(2.15);

        const fakeFetch: typeof fetch = async (input) => {
            const url = String(input);
            if (url.includes('/market/stocks/universe')) {
                return new Response(
                    JSON.stringify({
                        stocks: [
                            { ticker: 'AAPL', description: 'Apple Inc.', exchange: 'NASDAQ' },
                            { ticker: 'NVDA', description: 'NVIDIA CORP', exchange: 'NASDAQ' },
                            { ticker: 'PLTR', description: 'Palantir Technologies Inc.', exchange: 'NASDAQ' },
                            { ticker: 'SNOW', description: 'Snowflake Inc.', exchange: 'NYSE' },
                        ],
                    }),
                    { status: 200 },
                );
            }
            if (url.includes('/market/stocks/bars')) {
                return new Response(JSON.stringify({ bars }), { status: 200 });
            }
            if (url.includes('/market/stocks/quote')) {
                return new Response(
                    JSON.stringify({
                        ticker: 'NVDA',
                        price: 127.99,
                        changePct: 2.1,
                        volume: 30_000_000,
                        marketCap: '3,084,585,510,000',
                        sector: 'Technology',
                    }),
                    { status: 200 },
                );
            }
            if (url.includes('/market/research/financials')) {
                return new Response(
                    JSON.stringify({
                        ticker: 'NVDA',
                        cik: '0001045810',
                        name: 'NVIDIA CORP',
                        annual: [
                            {
                                period: '2026-FY',
                                filed: '2026-02-25',
                                revenue: 60_920_000_000,
                                netIncome: 29_760_000_000,
                                eps: 1.19,
                                totalEquity: 42_978_000_000,
                            },
                        ],
                        quarterly: [],
                        kpis: {
                            revenue: 60_920_000_000,
                            netIncome: 29_760_000_000,
                            eps: 1.19,
                            freeCashFlow: null,
                            revGrowthPct: 125.9,
                        },
                    }),
                    { status: 200 },
                );
            }
            if (url.includes('/market/research/valuations')) {
                return new Response(
                    JSON.stringify({
                        valuations: [
                            { ticker: 'NVDA', assetType: 'stocks', currentPrice: 127.99, fairValue: 145.5, upsidePct: 13.68, zScore: -0.78, regime: 'Undervalued' },
                            { ticker: 'SPX', assetType: 'index', currentPrice: 6050.25, fairValue: 5980.0, upsidePct: -1.16, zScore: 0.22, regime: 'Fair Value' },
                        ],
                    }),
                    { status: 200 },
                );
            }
            if (url.includes('/market/research/filings')) {
                return new Response(JSON.stringify({ ticker: 'NVDA', cik: '0001045810', name: 'NVIDIA CORP', filings: [], insiders: [] }), { status: 200 });
            }
            if (url.includes('/market/research/bundle')) {
                return new Response(JSON.stringify({ ticker: 'NVDA', news: [{ title: 'NVDA Update', publisher: 'News', link: 'https://example.com', publishedAt: '2026-12-09' }] }), { status: 200 });
            }
            if (url.includes('/market/research/macro')) {
                return new Response(
                    JSON.stringify({
                        fred: [
                            { id: 'FEDFUNDS', name: 'Fed Funds', date: '2026-12-01', value: 4.33, change: 0 },
                            { id: 'DGS10', name: '10Y Yield', date: '2026-12-08', value: 4.25, change: 0.02 },
                            { id: 'GDP', name: 'GDP', date: '2026-10-01', value: 33056, change: 400 },
                            { id: 'M2SL', name: 'M2', date: '2026-10-01', value: 23532, change: 120 },
                            { id: 'CP', name: 'Corp Profits', date: '2026-07-01', value: 4419, change: 90 },
                            { id: 'BOGZ1FL893064105Q', name: 'Equities MV', date: '2026-04-01', value: 123687233, change: 1000000 },
                        ],
                    }),
                    { status: 200 },
                );
            }
            return new Response('{}', { status: 200 });
        };

        const generateGemini = vi.fn(async (req: { prompt: string }) => {
            if (req.prompt.includes('missing financial & valuation fields')) {
                return JSON.stringify({
                    forwardPe: '29.4x',
                    pegRatio: 1.28,
                    freeCashFlow: 64_200_000_000,
                    fcfYieldPct: 2.08,
                    dividendYieldPct: 0.03,
                    fairValueMid: 152.0,
                    dcfLow: 138,
                    dcfHigh: 168,
                    historicalAvgPe: 44.5,
                    impliedGrowthPct: 28.4,
                    peerCompare: 'NVDA vs AMD/AVGO leads datacenter GPU margin expansion.',
                    valuationNotes: 'Hyperscaler AI capex sustains >50% ROIC.',
                });
            }
            return JSON.stringify({
                quote: { ticker: 'NVDA', price: 127.99, changePct: 2.1, marketCap: '$3.08T', sector: 'Technology' },
                quant: { sharpeRatio: 1.85, sortinoRatio: 2.6, omegaRatio: 1.55, martinRatio: 3.1, evToEbitda: 42.1, roicPct: 118.5 },
            });
        });

        const host = document.createElement('div');
        document.body.append(host);
        const dialog = new MarketResearchDialog({
            host,
            activeSymbol: () => 'NASDAQ:NVDA',
            fetcher: fakeFetch,
            geminiApiKey: 'AIza-test-pro-key',
            generateGemini,
        });
        disposers.push(() => dialog.destroy());

        dialog.open('kpis');
        await settled(80);
        const dlgEl = host.querySelector<HTMLElement>('.vela-mr-dialog')!;
        // Raw numeric Market Cap formats into $3.08T, 52W range computes from bars, and missing FCF/PEG/Forward P/E are filled
        expect(dlgEl.textContent).toContain('$3.08T');
        expect(dlgEl.textContent).toContain('$96.00 – $');
        expect(dlgEl.textContent).toContain('29.4x');
        expect(dlgEl.textContent).toContain('1.28x');
        expect(dlgEl.textContent).toContain('$64.20B');

        // Switch to Valuation tab and inspect SVG fan chart + Top US Stocks & Indices selector + Fair-Value Matrix
        const valTab = [...dlgEl.querySelectorAll<HTMLButtonElement>('.vela-mr-tabs [data-slot="tabs-trigger"]')].find((b) =>
            b.textContent?.includes('Valuation'),
        )!;
        valTab.click();
        await settled();

        const svg = dlgEl.querySelector('svg.vela-mr-val-svg')!;
        expect(svg).not.toBeNull();
        expect(svg.querySelectorAll('polygon.vela-mr-val-band-outer')).toHaveLength(1);
        expect(svg.querySelectorAll('polygon.vela-mr-val-band-inner')).toHaveLength(1);
        expect(svg.querySelectorAll('polyline.vela-mr-val-std-line')).toHaveLength(4);
        expect(svg.querySelectorAll('polygon.vela-mr-val-spread-area')).toHaveLength(2);
        expect(svg.querySelectorAll('rect.vela-mr-val-spread-bar').length).toBeGreaterThanOrEqual(30);
        expect(svg.querySelectorAll('polyline.vela-mr-val-spread-line')).toHaveLength(1);
        expect(svg.querySelectorAll('polyline.vela-mr-val-fair-line').length).toBeGreaterThanOrEqual(1);
        expect(dlgEl.querySelector('.vela-mr-xhair-hud')!.textContent).toContain('Spread ');
        // Zone-colored segments & high/low markers + Zoom controls + Gemini DCF analysis
        expect(svg.querySelectorAll('line.vela-mr-val-seg').length).toBeGreaterThanOrEqual(30);
        expect(svg.querySelector('circle.vela-mr-val-marker[data-kind="low"]')).not.toBeNull();
        const zoomInBtn = dlgEl.querySelector<HTMLButtonElement>('[data-zoom-action="zoom-in"]')!;
        zoomInBtn.click();
        await settled();
        const zoomedSegs = dlgEl.querySelectorAll('svg.vela-mr-val-svg line.vela-mr-val-seg').length;
        expect(zoomedSegs).toBeLessThan(39);
        dlgEl.querySelector<HTMLButtonElement>('[data-zoom-action="reset"]')!.click();
        await settled();

        expect(dlgEl.textContent).toContain('Hybrid Fair Value');
        expect(dlgEl.textContent).toContain('Discounted Cash Flow (DCF) Analysis');
        expect(dlgEl.textContent).toContain('WACC Discount Rate');
        expect(dlgEl.textContent).toContain('Hyperscaler AI capex sustains >50% ROIC.');

        const pillTickers = [...dlgEl.querySelectorAll<HTMLElement>('.vela-mr-val-pills .vela-mr-val-pill')].map((el) => el.dataset.ticker);
        expect(pillTickers).toEqual(expect.arrayContaining(['AAPL', 'NVDA', 'SPY', 'QQQ', 'SPX', 'NDX', 'DJI', 'RUT', 'VIX']));
        expect(dlgEl.textContent).toContain('Top US Stocks & Indices Fair-Value Matrix');
        expect(dlgEl.textContent).toContain('SPX');
        // Verify all 9 valuation indicators drive the Valuation Graph & render cards
        const indButtons = [...dlgEl.querySelectorAll<HTMLElement>('[data-indicator]')].map((b) => b.dataset.indicator);
        expect(indButtons).toEqual(['all', 'buffett', 'cape', 'erp', 'tobin_q', 'equity_alloc', 'div_yield', 'margin_debt', 'cap_profits', 'cap_m2']);
        expect(dlgEl.textContent).toContain('Institutional Valuation Indicator Suite');
        const capM2Btn = dlgEl.querySelector<HTMLButtonElement>('[data-indicator="cap_m2"]')!;
        capM2Btn.click();
        await settled();
        expect(dlgEl.querySelector<HTMLButtonElement>('[data-indicator="cap_m2"]')!.dataset.active).toBe('1');
        expect(dlgEl.textContent).toContain('Stock Valuation Graph · NVDA (Cap / M2');

        // Switch to Investor LTPI tab: check Gauge (-1..+1), Quant Cloud, 1Y Backtested Z-score overlay SVG, 3 Custom Technical inputs, & Reload button
        const ltpiTab = [...dlgEl.querySelectorAll<HTMLButtonElement>('.vela-mr-tabs [data-slot="tabs-trigger"]')].find((b) =>
            b.textContent?.includes('LTPI'),
        )!;
        ltpiTab.click();
        await settled();

        expect(dlgEl.textContent).toContain('Investor LTPI — Long Term Probability Indicator');
        expect(dlgEl.querySelector('svg.vela-mr-gauge-svg')).not.toBeNull();
        expect(dlgEl.querySelectorAll('.vela-mr-cloud-chip').length).toBeGreaterThanOrEqual(5);

        const sdcaSvg = dlgEl.querySelector('svg.vela-mr-sdca-svg')!;
        expect(sdcaSvg).not.toBeNull();
        expect(sdcaSvg.querySelector('polyline.vela-mr-sdca-price')).not.toBeNull();
        expect(sdcaSvg.querySelectorAll('line.vela-mr-sdca-seg').length).toBeGreaterThanOrEqual(30);
        expect(sdcaSvg.querySelectorAll('rect.vela-mr-sdca-zone')).toHaveLength(4);

        const customInputs = dlgEl.querySelectorAll<HTMLInputElement>('.vela-mr-custom-z');
        expect(customInputs).toHaveLength(3);
        const beforeText = dlgEl.textContent ?? '';
        customInputs[0]!.value = '2.5';
        customInputs[0]!.dispatchEvent(new Event('input'));
        await settled();
        expect(dlgEl.textContent).not.toBe(beforeText);
        expect(dlgEl.textContent).toContain('Custom Tech (1)');

        const liveReloadBtn = dlgEl.querySelector<HTMLButtonElement>('.vela-mr-ltpi-reload')!;
        const callsBefore = generateGemini.mock.calls.length;
        liveReloadBtn.click();
        await settled(60);
        expect(generateGemini.mock.calls.length).toBeGreaterThan(callsBefore);

        // Stock search dropdown shows all available curated + universe stocks, filters by query, and switches ticker on selection
        const searchToggle = dlgEl.querySelector<HTMLButtonElement>('.vela-mr-search-toggle')!;
        const searchMenu = dlgEl.querySelector<HTMLElement>('.vela-mr-search-menu')!;
        const searchInput = dlgEl.querySelector<HTMLInputElement>('.vela-mr-ticker-input')!;
        expect(searchMenu.hidden).toBe(true);
        searchToggle.click();
        await settled();
        expect(searchMenu.hidden).toBe(false);
        const allItems = [...dlgEl.querySelectorAll<HTMLElement>('.vela-mr-search-item')].map((el) => el.dataset.ticker);
        expect(allItems.length).toBeGreaterThan(20);
        expect(allItems).toEqual(expect.arrayContaining(['AAPL', 'NVDA', 'PLTR', 'SNOW', 'SPX']));

        searchInput.value = 'Palantir';
        searchInput.dispatchEvent(new Event('input'));
        await settled();
        const filtered = [...dlgEl.querySelectorAll<HTMLButtonElement>('.vela-mr-search-item')];
        expect(filtered.map((el) => el.dataset.ticker)).toEqual(['PLTR']);
        filtered[0]!.dispatchEvent(new Event('pointerdown', { bubbles: true }));
        await settled(60);
        expect(searchMenu.hidden).toBe(true);
        expect(searchInput.value).toBe('PLTR');
        expect(dlgEl.querySelector('.vela-mr-quote-badge')!.textContent).toContain('PLTR');

        // Switch to WSA (Wall Street Analysis) tab: verify High Value (Cheaper) / Low Value (Costly) curve & Street methods
        const wsaTab = [...dlgEl.querySelectorAll<HTMLButtonElement>('.vela-mr-tabs [data-slot="tabs-trigger"]')].find((b) =>
            b.textContent?.includes('WSA'),
        )!;
        wsaTab.click();
        await settled();
        expect(dlgEl.textContent).toContain('Wall Street Analysis (WSA');
        expect(dlgEl.textContent).toContain('Benjamin Graham Intrinsic Formula');
        expect(dlgEl.textContent).toContain('Peter Lynch GARP Fair Value');
        expect(dlgEl.textContent).toContain('Joel Greenblatt Magic Formula');
        const wsaSvg = dlgEl.querySelector('svg.vela-mr-wsa-svg')!;
        expect(wsaSvg).not.toBeNull();
        expect(wsaSvg.querySelectorAll('rect.vela-mr-wsa-zone')).toHaveLength(3);
        expect(wsaSvg.querySelectorAll('line.vela-mr-wsa-seg').length).toBeGreaterThanOrEqual(30);
    });

    it('runs 10Y LTPI backtest with 6-segment Trend-Catching indicators, Flows overlay toggle, hover HUD, and period zoom', async () => {
        const bars10Y = Array.from({ length: 2620 }, (_, i) => ({
            time: 1_450_000_000_000 + i * 86_400_000,
            open: 100 + i * 0.08 + Math.sin(i / 22) * 8,
            high: 104 + i * 0.08 + Math.sin(i / 22) * 8,
            low: 96 + i * 0.08 + Math.sin(i / 22) * 8,
            close: 100 + i * 0.09 + Math.sin(i / 22) * 8,
            volume: 2_000_000 + (i % 7) * 400_000,
        }));
        const risk = computeQuantRiskMetrics(bars10Y, 4.25);
        const quality = computeFundamentalQualityMetrics({
            revenue: 100_000_000_000,
            netIncome: 28_000_000_000,
            freeCashFlow: 26_000_000_000,
            totalEquity: 65_000_000_000,
            totalDebt: 20_000_000_000,
            marketCapNum: 850_000_000_000,
        });
        const val = computeValuationModel(bars10Y, { ticker: 'MSFT' });

        // Core 5 weighted segments (Trend 40%, Technical Regime 20%, Fundamental 15%, Macro 15%, Valuation 10%) + 10Y 2,520-day backtest
        const dashCore = computeLtpiDashboard({
            ticker: 'MSFT',
            bars: bars10Y,
            valuation: val,
            risk,
            quality,
            yieldSpread10y2y: -0.35,
            hyOasPct: 6.2,
            hyOasChange: 0.45,
            indproChange: -0.4,
            m2YoyChangePct: 3.8,
            vixLevel: 26,
            marketBreadthPct: 48,
            earningsSurprisePct: 6.5,
            equityRiskPremiumPct: 1.8,
            capeRatio: 32,
            dcfMarginOfSafetyPct: 14.5,
            revGrowthPct: 18,
            operatingMarginPct: 28,
            includeFlowsOverlay: false,
        });
        expect(dashCore.backtestPoints).toHaveLength(2520);
        expect(dashCore.backtestStats.observations).toBe(2520);
        expect(dashCore.segments.map((s) => `${s.id}:${s.weight}`)).toEqual([
            'trend:0.4',
            'technical:0.2',
            'fundamental:0.15',
            'macro:0.15',
            'valuation:0.1',
        ]);
        expect(dashCore.macroVetoActive).toBe(true);
        expect(Number.isFinite(dashCore.vamZ)).toBe(true);
        expect(dashCore.quantCloud.some((q) => q.name === 'VAM Vol-Adj')).toBe(true);
        const trendTxt = dashCore.segments.find((s) => s.id === 'trend')!.drivers.join(' ');
        expect(trendTxt).toContain('VAM (Vol-Adj Mom)');
        expect(trendTxt).toContain('HMA(55)');
        expect(trendTxt).toContain('KAMA');
        expect(trendTxt).toContain('CHOP');
        expect(trendTxt).not.toContain('210-DMA');
        const techTxt = dashCore.segments.find((s) => s.id === 'technical')!.drivers.join(' ');
        expect(techTxt).toContain('BB/KC Squeeze');
        expect(techTxt).toContain('Tail Skew Z');
        expect(techTxt).toContain('CBOE VIX');
        expect(dashCore.segments.find((s) => s.id === 'fundamental')!.drivers.join(' ')).toContain('Rule of 40');
        expect(dashCore.segments.find((s) => s.id === 'macro')!.drivers.join(' ')).toContain('M2 Liquidity Δ');
        expect(dashCore.segments.find((s) => s.id === 'valuation')!.drivers.join(' ')).toContain('DCF Margin of Safety');

        // Enabling Flows & Sentiment overlay appends optional flows segment cleanly with CMF(20) + OBV Z
        const dashWithFlows = computeLtpiDashboard({
            ticker: 'MSFT',
            bars: bars10Y,
            valuation: val,
            risk,
            quality,
            shortInterestPct: 1.8,
            includeFlowsOverlay: true,
        });
        const flowsSeg = dashWithFlows.segments.find((s) => s.id === 'flows')!;
        expect(flowsSeg).toBeDefined();
        expect(flowsSeg.drivers.join(' ')).toContain('CMF(20)');

        // Verify LTPI UI renders 10Y Backtest controls (3M, 6M, 1Y, 3Y, 5Y, 10Y), live VIXCLS integration, Flows toggle, HUD & period drag-zoom
        const fakeFetch: typeof fetch = async (input) => {
            const url = String(input);
            if (url.includes('/market/stocks/bars')) {
                return new Response(JSON.stringify({ bars: bars10Y }), { status: 200 });
            }
            if (url.includes('/market/stocks/quote')) {
                return new Response(JSON.stringify({ ticker: 'MSFT', price: bars10Y[bars10Y.length - 1]!.close, changePct: 0.85, volume: 22_000_000, marketCap: '$3.10T' }), { status: 200 });
            }
            if (url.includes('/market/research/macro')) {
                return new Response(
                    JSON.stringify({
                        fred: [
                            { id: 'T10Y2Y', name: '10Y-2Y', date: '2026-12-08', value: 0.18, change: 0.04 },
                            { id: 'VIXCLS', name: 'VIX', date: '2026-12-08', value: 16.4, change: -0.6 },
                            { id: 'BAMLH0A0HYM2', name: 'HY OAS', date: '2026-12-07', value: 3.63, change: -0.08 },
                            { id: 'INDPRO', name: 'INDPRO', date: '2026-10-01', value: 102.2, change: 0.15 },
                        ],
                    }),
                    { status: 200 },
                );
            }
            return new Response('{}', { status: 200 });
        };

        const host = document.createElement('div');
        document.body.append(host);
        const dialog = new MarketResearchDialog({
            host,
            activeSymbol: () => 'NASDAQ:MSFT',
            fetcher: fakeFetch,
        });
        disposers.push(() => dialog.destroy());

        dialog.open('ltpi');
        await settled(80);
        const dlgEl = host.querySelector<HTMLElement>('.vela-mr-dialog')!;
        expect(dlgEl.textContent).toContain('10Y Backtested Price vs LTPI Z-Score Risk Overlay');
        expect(dlgEl.textContent).toContain('2520d');
        expect(dlgEl.textContent).toContain('CBOE VIX: 16.4');

        // Flows toggle dynamically adds Flows & Sentiment segment to the live dashboard
        const flowsToggle = dlgEl.querySelector<HTMLButtonElement>('.vela-mr-flows-toggle')!;
        flowsToggle.click();
        await settled();
        expect(dlgEl.textContent).toContain('Flows & Sentiment');

        // Period zoom buttons (3M, 6M, 1Y, 3Y, 5Y, 10Y) dynamically slice exact displayed trading day span
        dlgEl.querySelector<HTMLButtonElement>('[data-ltpi-zoom="3m"]')!.click();
        await settled();
        const segs3m = dlgEl.querySelectorAll('svg.vela-mr-sdca-svg line.vela-mr-sdca-seg').length;
        expect(segs3m).toBeLessThan(90);

        dlgEl.querySelector<HTMLButtonElement>('[data-ltpi-zoom="3y"]')!.click();
        await settled();
        const segs3y = dlgEl.querySelectorAll('svg.vela-mr-sdca-svg line.vela-mr-sdca-seg').length;
        expect(segs3y).toBeGreaterThan(700);

        // Drag-to-select particular period directly on SVG marquee zooms cleanly
        const svg = dlgEl.querySelector<SVGSVGElement>('svg.vela-mr-sdca-svg')!;
        svg.dispatchEvent(new MouseEvent('pointerdown', { clientX: 120, clientY: 100 }));
        svg.dispatchEvent(new MouseEvent('pointermove', { clientX: 280, clientY: 100 }));
        svg.dispatchEvent(new MouseEvent('pointerup', { clientX: 280, clientY: 100 }));
        await settled();
        const segsDragged = dlgEl.querySelectorAll('svg.vela-mr-sdca-svg line.vela-mr-sdca-seg').length;
        expect(segsDragged).toBeLessThan(segs3y);
        expect(dlgEl.querySelector('.vela-mr-xhair-hud')!.textContent).toContain('Spot $');
    });

    it('runs 10Y WSA historical curve (2,520d) with period presets, custom date zoom, marquee drag-zoom, and HUD', async () => {
        const bars10Y = Array.from({ length: 2620 }, (_, i) => ({
            time: 1_451_606_400_000 + i * 86_400_000, // 2016-01-01 onward daily bars (10Y+)
            open: 110 + i * 0.14 + Math.sin(i / 28) * 10,
            high: 115 + i * 0.14 + Math.sin(i / 28) * 10,
            low: 105 + i * 0.14 + Math.sin(i / 28) * 10,
            close: 110 + i * 0.15 + Math.sin(i / 28) * 10,
            volume: 3_000_000 + (i % 5) * 250_000,
        }));
        const val = computeValuationModel(bars10Y, { ticker: 'MSFT' });
        const wsa = computeWallStreetAnalysis({
            ticker: 'MSFT',
            currentPrice: bars10Y[bars10Y.length - 1]!.close,
            eps: 12.1,
            bookValuePerShare: 38.4,
            freeCashFlow: 72_000_000_000,
            operatingIncome: 109_000_000_000,
            shares: 7_430_000_000,
            marketCap: 3_100_000_000_000,
            netDebt: -25_000_000_000,
            revGrowthPct: 16,
            dividendYieldPct: 0.72,
            roicPct: 29,
            treasury10yPct: 4.25,
            vixLevel: 18.2,
            bars: bars10Y,
            valuation: val,
        });
        expect(wsa.historyPoints).toHaveLength(2520);
        expect(wsa.ewmaVolPct).toBeGreaterThan(5);
        expect(wsa.volAdjustedValueScore).toBeGreaterThanOrEqual(4);
        expect(wsa.volAdjustedValueScore).toBeLessThanOrEqual(96);
        expect(wsa.models.some((m) => m.method.includes('Volatility-Adjusted Hurdle Value'))).toBe(true);
        expect(wsa.historyPoints[wsa.historyPoints.length - 1]!.annVolPct).toBeGreaterThan(5);

        const fakeFetch: typeof fetch = async (input) => {
            const url = String(input);
            if (url.includes('/market/stocks/bars')) {
                return new Response(JSON.stringify({ bars: bars10Y }), { status: 200 });
            }
            if (url.includes('/market/stocks/quote')) {
                return new Response(
                    JSON.stringify({
                        ticker: 'MSFT',
                        price: bars10Y[bars10Y.length - 1]!.close,
                        changePct: 1.12,
                        volume: 21_500_000,
                        marketCap: '$3.10T',
                    }),
                    { status: 200 },
                );
            }
            return new Response('{}', { status: 200 });
        };

        const host = document.createElement('div');
        document.body.append(host);
        const dialog = new MarketResearchDialog({
            host,
            activeSymbol: () => 'NASDAQ:MSFT',
            fetcher: fakeFetch,
        });
        disposers.push(() => dialog.destroy());

        dialog.open('wsa');
        await settled(80);
        const dlgEl = host.querySelector<HTMLElement>('.vela-mr-dialog')!;
        expect(dlgEl.textContent).toContain('10Y Historical Wall Street Value Curve');
        expect(dlgEl.textContent).toContain('Vol-Adj Hurdle Score');
        expect(dlgEl.textContent).toContain('EWMA Vol / Regime');
        expect(dlgEl.querySelectorAll('svg.vela-mr-wsa-svg line.vela-mr-wsa-seg').length).toBeGreaterThan(2200);

        // Quick period buttons slice 1Y and 3Y cleanly
        dlgEl.querySelector<HTMLButtonElement>('[data-wsa-zoom="1y"]')!.click();
        await settled();
        const segs1y = dlgEl.querySelectorAll('svg.vela-mr-wsa-svg line.vela-mr-wsa-seg').length;
        expect(segs1y).toBeGreaterThan(200);
        expect(segs1y).toBeLessThan(280);

        dlgEl.querySelector<HTMLButtonElement>('[data-wsa-zoom="3y"]')!.click();
        await settled();
        const segs3y = dlgEl.querySelectorAll('svg.vela-mr-wsa-svg line.vela-mr-wsa-seg').length;
        expect(segs3y).toBeGreaterThan(700);
        expect(segs3y).toBeLessThan(800);

        // Custom date inputs filter exact calendar range on Apply Dates click
        const fromInput = dlgEl.querySelector<HTMLInputElement>('[data-wsa-from]')!;
        const toInput = dlgEl.querySelector<HTMLInputElement>('[data-wsa-to]')!;
        fromInput.value = '2022-03-01';
        toInput.value = '2022-09-01';
        dlgEl.querySelector<HTMLButtonElement>('[data-wsa-date-apply]')!.click();
        await settled();
        const segsCustom = dlgEl.querySelectorAll('svg.vela-mr-wsa-svg line.vela-mr-wsa-seg').length;
        expect(segsCustom).toBeGreaterThan(150);
        expect(segsCustom).toBeLessThan(200);
        const hudText = dlgEl.querySelector('.vela-mr-xhair-hud')!.textContent ?? '';
        expect(hudText).toContain('2022-03-01 → 2022-09-01 (185d)');
        expect(hudText).toContain('Value ');
        expect(hudText).toContain('Vol ');

        // Drag-to-select custom window on SVG narrows selection cleanly
        const svg = dlgEl.querySelector<SVGSVGElement>('svg.vela-mr-wsa-svg')!;
        svg.dispatchEvent(new MouseEvent('pointerdown', { clientX: 140, clientY: 100 }));
        svg.dispatchEvent(new MouseEvent('pointermove', { clientX: 280, clientY: 100 }));
        svg.dispatchEvent(new MouseEvent('pointerup', { clientX: 280, clientY: 100 }));
        await settled();
        const segsDragged = dlgEl.querySelectorAll('svg.vela-mr-wsa-svg line.vela-mr-wsa-seg').length;
        expect(segsDragged).toBeLessThan(segsCustom);
    });

    it('toggles fullscreen mode cleanly on both LTPI and WSA views and resets on close', async () => {
        const fakeFetch: typeof fetch = async (input) => {
            const url = String(input);
            if (url.includes('/market/stocks/quote')) {
                return new Response(
                    JSON.stringify({ ticker: 'AAPL', price: 224.5, changePct: 0.9, volume: 32_000_000, marketCap: '$3.40T' }),
                    { status: 200 },
                );
            }
            if (url.includes('/market/stocks/bars')) {
                const startMs = Date.UTC(2021, 0, 4);
                const bars = Array.from({ length: 300 }, (_, i) => ({
                    time: Math.floor((startMs + i * 86_400_000) / 1000),
                    open: 150 + i * 0.25,
                    high: 152 + i * 0.25,
                    low: 149 + i * 0.25,
                    close: 151 + i * 0.25,
                    volume: 20_000_000,
                }));
                return new Response(JSON.stringify({ bars }), { status: 200 });
            }
            return new Response('{}', { status: 200 });
        };

        const host = document.createElement('div');
        document.body.append(host);
        const dialog = new MarketResearchDialog({
            host,
            activeSymbol: () => 'NASDAQ:AAPL',
            fetcher: fakeFetch,
        });
        disposers.push(() => dialog.destroy());

        dialog.open('ltpi');
        await settled(80);
        const dlgEl = host.querySelector<HTMLElement>('.vela-mr-dialog')!;
        let nativeFullEl: Element | null = null;
        let requestCalls = 0;
        let exitCalls = 0;
        Object.defineProperty(dlgEl, 'requestFullscreen', {
            configurable: true,
            value: async () => {
                requestCalls += 1;
                nativeFullEl = dlgEl;
            },
        });
        Object.defineProperty(document, 'fullscreenElement', {
            configurable: true,
            get: () => nativeFullEl,
        });
        Object.defineProperty(document, 'exitFullscreen', {
            configurable: true,
            value: async () => {
                exitCalls += 1;
                nativeFullEl = null;
            },
        });

        try {
            const ltpiFsBtn = dlgEl.querySelector<HTMLButtonElement>('[data-mr-fullscreen]')!;
            expect(ltpiFsBtn).toBeTruthy();
            expect(ltpiFsBtn.textContent).toContain('Full screen');
            expect(ltpiFsBtn.getAttribute('aria-pressed')).toBe('false');

            // Enter fullscreen from LTPI
            ltpiFsBtn.click();
            await settled();
            expect(dlgEl.dataset.fullscreen).toBe('1');
            expect(ltpiFsBtn.dataset.active).toBe('1');
            expect(ltpiFsBtn.getAttribute('aria-pressed')).toBe('true');
            expect(ltpiFsBtn.textContent).toContain('Exit Full screen');
            expect(requestCalls).toBe(1);

            // Switch to WSA while fullscreen remains active
            const wsaTab = dlgEl.querySelector<HTMLButtonElement>('[data-slot="tabs-trigger"][data-value="wsa"]')!;
            wsaTab.click();
            await settled(40);
            const wsaFsBtn = dlgEl.querySelector<HTMLButtonElement>('[data-mr-fullscreen]')!;
            expect(wsaFsBtn).toBeTruthy();
            expect(dlgEl.dataset.fullscreen).toBe('1');
            expect(wsaFsBtn.getAttribute('aria-pressed')).toBe('true');
            expect(wsaFsBtn.textContent).toContain('Exit Full screen');

            // Exit fullscreen from WSA
            wsaFsBtn.click();
            await settled();
            expect(dlgEl.dataset.fullscreen).toBe('0');
            expect(wsaFsBtn.getAttribute('aria-pressed')).toBe('false');
            expect(wsaFsBtn.textContent).toContain('Full screen');
            expect(exitCalls).toBe(1);

            // Re-enter fullscreen from WSA and verify dialog.close() cleans it up
            wsaFsBtn.click();
            await settled();
            expect(dlgEl.dataset.fullscreen).toBe('1');
            dialog.close();
            await settled();
            expect(dlgEl.dataset.fullscreen).toBe('0');
        } finally {
            delete (document as unknown as Record<string, unknown>).fullscreenElement;
            delete (document as unknown as Record<string, unknown>).exitFullscreen;
        }
    });

    it('uses 10-K/10-Q EPS & 3Y CAGR, down-weights Graham Number for buybacks, fixes calm vol label, unifies ERP, reconciles LTPI, proves zero lookahead, and computes OOS 3M/6M/12M returns', () => {
        // Construct 960 bars across 4 distinct unseen market regimes (rally, drawdown, base, breakout)
        // with low realized EWMA vol (~16-19%, below 12M average) near the final stable stretch
        const totalDays = 960;
        const startMs = Date.UTC(2023, 0, 2);
        const bars = Array.from({ length: totalDays }, (_, i) => {
            const t = Math.floor((startMs + i * 86_400_000) / 1000);
            let close: number;
            if (i < 300) {
                close = 160 + (i / 300) * 65 + Math.sin(i / 11) * 6.5;
            } else if (i < 500) {
                close = 225 - ((i - 300) / 200) * 45 + Math.cos(i / 8) * 7.5;
            } else if (i < 915) {
                // Realistic ~25% 12M realized volatility across trailing year prior to final calm month
                const jitter = i % 2 === 0 ? 3.2 : -3.0;
                close = 180 + ((i - 500) / 415) * 165 + jitter + Math.sin(i / 10) * 5.5;
            } else {
                // Recent 45 trading days: calm consolidation (~14-18% EWMA vol -> ~0.65-0.75x 12M average)
                close = 345 + ((i - 915) / 45) * 7 + Math.sin(i / 7) * 1.1;
            }
            return {
                time: t,
                open: close * 0.997,
                high: close * 1.006,
                low: close * 0.994,
                close,
                volume: 38_000_000,
            };
        });

        const valModel = computeValuationModel(bars, { ticker: 'AAPL', currentPrice: 352 });
        const dcf = computeDcfAnalysis({
            ticker: 'AAPL',
            currentPrice: 352,
            freeCashFlow: 118_000_000_000,
            marketCap: 5_280_000_000_000,
            netDebt: 40_000_000_000,
            revGrowthPct: 2.0,
            analystGrowthPct: 16.5,
            epsCagr3yPct: 21.4,
        });
        expect(dcf).not.toBeNull();
        expect(dcf!.fcfCagr5yPct).toBeGreaterThan(14);

        const pitFilings = [
            { filedMs: Date.UTC(2023, 10, 1), eps: 6.09 },
            { filedMs: Date.UTC(2024, 10, 1), eps: 7.46 },
            { filedMs: Date.UTC(2026, 9, 30), eps: 8.98 },
        ];

        const wsa = computeWallStreetAnalysis({
            ticker: 'AAPL',
            currentPrice: 352,
            eps: 8.98,
            bookValuePerShare: 4.9,
            freeCashFlow: 118_000_000_000,
            operatingIncome: 142_000_000_000,
            marketCap: 5_280_000_000_000,
            netDebt: 40_000_000_000,
            buybacks: 86_400_000_000,
            priceToBook: 71.8,
            revGrowthPct: 2.0,
            analystGrowthPct: 14.5,
            epsCagr3yPct: 21.4,
            dividendYieldPct: 0.35,
            roicPct: 58,
            treasury10yPct: 5.08,
            vixLevel: 24.5, // Macro VIX elevated must NOT corrupt calm equity vol into "Elevated Volatility"
            bars,
            valuation: valModel,
            dcf,
            pointInTimeFilings: pitFilings,
        });

        // 1 & 2) Realistic growth (not 1%), reconciled Lynch PEG
        expect(wsa.growthPctUsed).toBeGreaterThan(15);
        expect(wsa.peterLynchFairValue!).toBeGreaterThan(150);
        const peNow = 352 / 8.98;
        expect(wsa.lynchPeg!).toBeCloseTo(peNow / (wsa.growthPctUsed + 0.35), 4);

        // 3) Graham Defensive Number excluded (weight = 0) on buyback-heavy AAPL
        expect(wsa.buybackHeavyAdjusted).toBe(true);
        const grahamNumRow = wsa.models.find((m) => m.method.includes('Defensive Number'))!;
        expect(grahamNumRow.weight).toBe(0);
        expect(grahamNumRow.verdict).toBe('Excluded (Buybacks)');

        // 4) Calm stock vol (<0.85x long average) reads Low Vol Compression, never Elevated Volatility
        expect(wsa.volRatio).toBeLessThan(0.85);
        expect(wsa.volRegimeLabel).toBe('Low Vol Compression');

        // 5) Unified ERP matches LTPI (2.55% E/P - 5.08% 10Y = -2.53%)
        const expectedErp = (8.98 / 352) * 100 - 5.08;
        expect(wsa.equityRiskPremiumPct!).toBeCloseTo(expectedErp, 2);

        const ltpi = computeLtpiDashboard({
            ticker: 'AAPL',
            bars,
            valuation: valModel,
            risk: computeQuantRiskMetrics(bars, 4.5),
            quality: computeFundamentalQualityMetrics({
                revenue: 420_000_000_000,
                netIncome: 120_000_000_000,
                freeCashFlow: 118_000_000_000,
                buybacks: 86_400_000_000,
                marketCapNum: 5_280_000_000_000,
            }),
            peRatio: peNow,
            treasury10yPct: 5.08,
            yieldSpread10y2y: 0.35,
            hyOasPct: 3.1,
            dcfMarginOfSafetyPct: dcf!.marginOfSafetyPct,
            revGrowthPct: 6.5,
            operatingMarginPct: 31.2,
            pointInTimeFilings: pitFilings,
        });

        // LTPI valuation ERP matches WSA ERP cleanly (no +0.49% vs -2.53% contradiction)
        const valSeg = ltpi.segments.find((s) => s.id === 'valuation')!;
        expect(valSeg.drivers.join(' ')).toContain(`${expectedErp.toFixed(2)}%`);

        // LTPI weighted segment sum reconciles exactly with aggregateZ & ltpiScore
        const recomputedAggZ = ltpi.segments.reduce((s, seg) => s + seg.zScore * seg.effectiveWeight, 0);
        const expectedAggZ = ltpi.macroVetoActive && recomputedAggZ > 0 ? recomputedAggZ * 0.65 : recomputedAggZ;
        expect(ltpi.aggregateZ).toBeCloseTo(expectedAggZ, 6);
        expect(ltpi.ltpiScore).toBeCloseTo(Math.tanh(ltpi.aggregateZ / 1.25), 6);

        // Zero-lookahead / non-repainting proof: truncate bars at 600 vs full 960 bars with post-600 shock & mutated 2026 filing
        const truncatedBars = bars.slice(0, 600);
        const shockedFutureBars = bars.map((b, idx) =>
            idx >= 600 ? { ...b, close: b.close * 0.35, high: b.high * 0.36, low: b.low * 0.34 } : b,
        );
        const mutatedFutureFilings = [
            pitFilings[0]!,
            pitFilings[1]!,
            { filedMs: Date.UTC(2026, 9, 30), eps: 0.5 }, // huge future EPS revision after bar 600
        ];
        const ltpiBefore = computeLtpiDashboard({
            ticker: 'AAPL',
            bars: truncatedBars,
            valuation: valModel,
            risk: computeQuantRiskMetrics(truncatedBars, 4.5),
            quality: computeFundamentalQualityMetrics({}),
            pointInTimeFilings: pitFilings,
        });
        const ltpiWithFutureShock = computeLtpiDashboard({
            ticker: 'AAPL',
            bars: shockedFutureBars,
            valuation: valModel,
            risk: computeQuantRiskMetrics(shockedFutureBars, 4.5),
            quality: computeFundamentalQualityMetrics({}),
            pointInTimeFilings: mutatedFutureFilings,
        });
        // Every overlapping pre-cutoff point (in the causal first 600 bars) must be bit-identical
        const wsaBefore = computeWallStreetAnalysis({
            ticker: 'AAPL',
            currentPrice: truncatedBars[truncatedBars.length - 1]!.close,
            bars: truncatedBars,
            pointInTimeFilings: pitFilings,
        });
        const wsaWithFutureShock = computeWallStreetAnalysis({
            ticker: 'AAPL',
            currentPrice: shockedFutureBars[shockedFutureBars.length - 1]!.close,
            eps: 0.5, // drastically different final spot overallValueScore must NOT leak to pre-600 history!
            bars: shockedFutureBars,
            pointInTimeFilings: mutatedFutureFilings,
        });
        const ltpiMap = new Map(ltpiWithFutureShock.backtestPoints.map((p) => [p.time, p]));
        const overlappedLtpi = ltpiBefore.backtestPoints.filter((p) => ltpiMap.has(p.time));
        expect(overlappedLtpi.length).toBeGreaterThan(200);
        for (const p of overlappedLtpi.slice(0, -1)) {
            const pAfter = ltpiMap.get(p.time)!;
            expect(pAfter.riskZ).toBeCloseTo(p.riskZ, 8);
            expect(pAfter.riskPct).toBeCloseTo(p.riskPct, 8);
        }
        const wsaMap = new Map(wsaWithFutureShock.historyPoints.map((p) => [p.time, p]));
        const overlappedWsa = wsaBefore.historyPoints.filter((p) => wsaMap.has(p.time));
        expect(overlappedWsa.length).toBeGreaterThan(200);
        for (const p of overlappedWsa.slice(0, -1)) {
            const pAfter = wsaMap.get(p.time)!;
            expect(pAfter.valueScore).toBeCloseTo(p.valueScore, 8);
            expect(pAfter.zone).toBe(p.zone);
        }

        // OOS Forward Returns (3M=63d, 6M=126d, 12M=252d) report on held-out unseen bars after warmup
        expect(ltpi.backtestStats.forwardReport.warmupBarsExcluded).toBeGreaterThanOrEqual(252);
        expect(ltpi.backtestStats.forwardReport.oosObservations).toBeGreaterThan(200);
        expect(ltpi.backtestStats.forwardReport.zones.map((z) => z.zone)).toEqual(['buy', 'accumulate', 'trim', 'sell']);

        expect(wsa.forwardReport.warmupBarsExcluded).toBeGreaterThanOrEqual(252);
        expect(wsa.forwardReport.oosObservations).toBeGreaterThan(300);
        expect(wsa.forwardReport.zones.map((z) => z.zone)).toEqual(['high-value', 'fair-value', 'low-value']);

        // Verify evaluateZoneForwardReturns exact 3M / 6M / 12M arithmetic on controlled unseen sequence
        const evalPts = Array.from({ length: 300 }, (_, i) => ({
            price: i < 200 ? 100 : 120,
            zone: (i % 2 === 0 ? 'high-value' : 'low-value') as 'high-value' | 'low-value',
        }));
        const exactReport = evaluateZoneForwardReturns(evalPts, ['high-value', 'low-value'], 252);
        expect(exactReport.warmupBarsExcluded).toBe(105);
        expect(exactReport.oosObservations).toBe(195);
        expect(exactReport.zones[0]!.avg3mPct).not.toBeNull();
    });

    it('reconciles Greenblatt quality-vs-pricey label, consistent intrinsic scoring without VAM double-counting, 100% weight sum, fresh 5.08% 10Y yield, and exact $352.27 spot spread', async () => {
        // 1) Integer weights sum strictly to 100% (never 99%)
        const pcts = allocateRoundedPercentages([0.9, 0.55, 1.0, 1.15, 1.35, 0.85, 0.45]);
        expect(pcts.reduce((a, b) => a + b, 0)).toBe(100);

        // 2) Greenblatt 3.1% EBIT/EV + 81% ROIC vs 5.08% 10Y Treasury must NOT score 84 High Value -> Quality / Pricey < 50
        const bars = Array.from({ length: 120 }, (_, i) => ({
            time: Math.floor((Date.UTC(2026, 5, 1) + i * 86_400_000) / 1000),
            open: 340,
            high: 355,
            low: 338,
            close: i === 119 ? 352.27 : 340 + (i / 120) * 12,
            volume: 30_000_000,
        }));
        const mcap = 5_280_000_000_000;
        const valModel = computeValuationModel(bars, { ticker: 'AAPL', currentPrice: 352.27 });
        const dcf = computeDcfAnalysis({
            ticker: 'AAPL',
            currentPrice: 352.27,
            freeCashFlow: 100_000_000_000,
            marketCap: mcap,
            netDebt: 40_000_000_000,
            analystGrowthPct: 14,
            epsCagr3yPct: 20,
        });
        const wsa = computeWallStreetAnalysis({
            ticker: 'AAPL',
            currentPrice: 352.27,
            eps: 8.98,
            bookValuePerShare: 4.9,
            freeCashFlow: 100_000_000_000,
            operatingIncome: (mcap + 40_000_000_000) * 0.031, // exact 3.1% EBIT/EV
            marketCap: mcap,
            netDebt: 40_000_000_000,
            buybacks: 86_400_000_000,
            roicPct: 81.0,
            treasury10yPct: 5.08,
            analystGrowthPct: 14,
            epsCagr3yPct: 20,
            bars,
            valuation: valModel,
            dcf,
        });

        const magicRow = wsa.models.find((m) => m.method.includes('Greenblatt'))!;
        expect(magicRow.verdict).toBe('Quality / Pricey');
        expect(magicRow.score0To100).toBeLessThan(50);

        // Vol-Adjusted Hurdle Value uses consistent scoreFromSpread curve (no VAM double-count) and lower weight (<10%)
        const volRow = wsa.models.find((m) => m.method.includes('Volatility-Adjusted Hurdle'))!;
        const grahamRow = wsa.models.find((m) => m.method.includes('Intrinsic Formula'))!;
        expect(volRow.formulaNote).not.toContain('VAM');
        const activeTotalW = wsa.models.reduce((a, m) => a + m.weight, 0);
        expect(volRow.weight / activeTotalW).toBeLessThan(0.1);
        // Same-direction spread gap stays close in score to Graham/DCF (never collapses to clamp 4)
        expect(Math.abs(volRow.score0To100 - grahamRow.score0To100)).toBeLessThan(20);

        // 3) Spot price override & fresh macro override stale cached AI ($349 / 4.92%) cleanly in MarketResearchDialog
        localStorage.setItem(
            'vela-research-ai-ticker-v1:AAPL',
            JSON.stringify({
                ticker: 'AAPL',
                updatedAt: Date.now(),
                model: 'gemini-3.5-flash',
                quote: { ticker: 'AAPL', price: 349.0, changePct: 0.1 },
                macro: {
                    yieldCurve: { date: '2026-11-28', yields: [{ tenor: '10 Yr', rate: 4.92 }] },
                    fred: [{ id: 'DGS10', name: '10Y', date: '2026-11-28', value: 4.92, change: 0 }],
                    econAsOf: '',
                    economicEvents: [],
                    cot: [],
                },
            }),
        );

        const fakeFetch: typeof fetch = async (input) => {
            const url = String(input);
            if (url.includes('/market/stocks/quote')) {
                return new Response(
                    JSON.stringify({ ticker: 'AAPL', price: 352.27, changePct: 0.94, volume: 35_000_000, marketCap: '$5.28T' }),
                    { status: 200 },
                );
            }
            if (url.includes('/market/stocks/bars')) {
                // Deliberately keep last daily bar close at 349.00 (previous close) while live quote is 352.27
                return new Response(
                    JSON.stringify({ bars: bars.map((b, i) => (i === bars.length - 1 ? { ...b, close: 349.0 } : b)) }),
                    { status: 200 },
                );
            }
            if (url.includes('/market/research/macro')) {
                return new Response(
                    JSON.stringify({
                        yieldCurve: { date: '12/03/2026', yields: [{ tenor: '10 Yr', rate: 4.92 }] },
                        fred: [{ id: 'DGS10', name: '10Y', date: '2026-12-10', value: 5.08, change: 0.04 }],
                        economicEvents: [],
                        cot: [],
                    }),
                    { status: 200 },
                );
            }
            if (url.includes('/market/research/financials')) {
                return new Response(
                    JSON.stringify({
                        ticker: 'AAPL',
                        annual: [{ period: '2026-09-26', periodEnd: '2026-09-26', filed: '2026-10-30', revenue: 430e9, netIncome: 130e9, operatingIncome: 145e9, eps: 8.98, freeCashFlow: 110e9, totalEquity: 72e9, shares: 15e9, buybacks: 86.4e9 }],
                        quarterly: [],
                        kpis: { eps: 8.98, epsCagr3yPct: 20.4, buybacks: 86.4e9 },
                    }),
                    { status: 200 },
                );
            }
            return new Response('{}', { status: 200 });
        };

        const host = document.createElement('div');
        document.body.append(host);
        const dialog = new MarketResearchDialog({
            host,
            // Regression: workspace active chart is BINANCE:BTCUSDT at $49,000 -> MUST NOT leak into AAPL valuation ($352.27)!
            activeSymbol: () => 'BINANCE:BTCUSDT',
            activePrice: () => 49_000,
            fetcher: fakeFetch,
        });
        disposers.push(() => dialog.destroy());

        dialog.open('wsa');
        await settled(80);
        const dlgEl = host.querySelector<HTMLElement>('.vela-mr-dialog')!;
        expect(dlgEl.querySelector('.vela-mr-quote-badge')!.textContent).toContain('$352.27');
        expect(dlgEl.querySelector('.vela-mr-quote-badge')!.textContent).not.toContain('49000');
        expect(dlgEl.textContent).toContain('Spot Price Used$352.27');
        expect(dlgEl.textContent).toContain('5.08% 10Y');

        // Shiller CAPE and spreads must stay at normal AAPL scale (never 5,866x CAPE or -99.5% spreads)
        const capeMatch = /Shiller CAPE\s*([0-9.]+)x/.exec(dlgEl.textContent ?? '');
        const capeVal = capeMatch ? parseFloat(capeMatch[1]!) : 0;
        expect(capeVal).toBeGreaterThan(15);
        expect(capeVal).toBeLessThan(120);

        // Verify spread column uses 352.27 (NOT 349.00) and Weight column sums to exact 100%
        const tables = dlgEl.querySelectorAll('table.vela-mr-table');
        const methodsTable = tables[tables.length - 1]!;
        const weightSum = [...methodsTable.querySelectorAll('tbody tr')]
            .map((tr) => tr.children[4]?.textContent ?? '0%')
            .reduce((sum, txt) => sum + (parseInt(txt, 10) || 0), 0);
        expect(weightSum).toBe(100);

        const grahamRowUi = [...methodsTable.querySelectorAll('tbody tr')].find((tr) =>
            tr.children[0]?.textContent?.includes('Intrinsic Formula'),
        )!;
        const grahamTarget = parseFloat((grahamRowUi.children[1]?.textContent ?? '').replace(/[^0-9.-]/g, ''));
        const grahamSpreadUi = parseFloat((grahamRowUi.children[2]?.textContent ?? '').replace(/[^0-9.-]/g, ''));
        const expectedSpreadAtSpot = ((grahamTarget - 352.27) / 352.27) * 100;
        expect(grahamSpreadUi).toBeCloseTo(expectedSpreadAtSpot, 1);

        // Statistical Log-Trend uses lower weight (<= 8%) & conservative window note
        const trendRowUi = [...methodsTable.querySelectorAll('tbody tr')].find((tr) =>
            tr.children[0]?.textContent?.includes('Log-Trend'),
        )!;
        expect(parseInt(trendRowUi.children[4]?.textContent ?? '99', 10)).toBeLessThanOrEqual(8);
        expect(trendRowUi.children[6]?.textContent).toContain('Conservative 5Y OLS');
    });

    it('scores 2017 cheap (~6% E/P vs 2.3% 10Y) as High Value green instead of false red, smooths weekly noise over 32d, and keeps 5Y log-trend conservative', () => {
        // 10Y AAPL-like history (2016..2026 = 2520+ bars):
        // - 2017 (~$38-42) with weekly zig-zag volatility, P/E ~16x (EPS $2.50), DGS10 ~2.3%, 15% 3Y CAGR -> CHEAP (High Value green)
        // - 2025-2026 (~$352) with P/E ~39x (EPS $8.98), DGS10 ~5.08%, rapid early run vs slower 5Y -> COSTLY (Low Value red)
        const totalBars = 2540;
        const startMs = Date.UTC(2016, 10, 1);
        const bars = Array.from({ length: totalBars }, (_, i) => {
            const t = startMs + i * Math.round((10 * 365.25 * 86_400_000) / totalBars);
            const frac = i / (totalBars - 1);
            // Rapid multiples expansion in first half (~32 -> 170), steadier growth in trailing 5Y (~170 -> 352)
            const base =
                frac < 0.5
                    ? 32 * Math.pow(170 / 32, frac / 0.5)
                    : 170 * Math.pow(352 / 170, (frac - 0.5) / 0.5);
            // Inject weekly +/- 3.5% zig-zag noise to prove 32d causal smoother eliminates weekly whip swings
            const zig = Math.sin((i * 2 * Math.PI) / 10) * 0.035 * base;
            const close = base + zig;
            return {
                time: Math.floor(t / 1000),
                open: close * 0.996,
                high: close * 1.01,
                low: close * 0.99,
                close,
                volume: 35_000_000,
            };
        });

        const pitFilings = [
            { filedMs: Date.UTC(2016, 9, 28), eps: 2.15, epsCagrPct: 14 },
            { filedMs: Date.UTC(2017, 10, 3), eps: 2.55, epsCagrPct: 16 },
            { filedMs: Date.UTC(2020, 10, 1), eps: 4.5, epsCagrPct: 18 },
            { filedMs: Date.UTC(2024, 10, 1), eps: 7.46, epsCagrPct: 14 },
            { filedMs: Date.UTC(2026, 9, 30), eps: 8.98, epsCagrPct: 15 },
        ];
        const dgs10History = [
            { dateMs: Date.UTC(2016, 10, 1), ratePct: 2.2 },
            { dateMs: Date.UTC(2017, 6, 1), ratePct: 2.3 },
            { dateMs: Date.UTC(2020, 6, 1), ratePct: 0.7 },
            { dateMs: Date.UTC(2024, 6, 1), ratePct: 4.4 },
            { dateMs: Date.UTC(2026, 10, 1), ratePct: 5.08 },
        ];

        // Conservative 5Y log-trend produces much lower fair value than 10Y extrapolation when early P/E re-rating happened in years 1-5
        const val10y = computeValuationModel(bars, { ticker: 'AAPL', currentPrice: 352 })!;
        const val5y = computeValuationModel(bars.slice(-1260), { ticker: 'AAPL', currentPrice: 352 })!;
        expect(val5y.modelFairValue).toBeLessThan(val10y.modelFairValue);

        const wsa = computeWallStreetAnalysis({
            ticker: 'AAPL',
            currentPrice: 352,
            eps: 8.98,
            treasury10yPct: 5.08,
            analystGrowthPct: 14,
            epsCagr3yPct: 16,
            bars,
            valuation: val5y,
            pointInTimeFilings: pitFilings,
            dgs10History,
        });

        // 2017 point-in-time (~$40 stock, $2.55 EPS => 6.3% E/P vs 2.3% 10Y = +4% ERP!) must score High Value (Green >= 60), NOT red!
        const yr2017Pts = wsa.historyPoints.filter((p) => {
            const yr = new Date(p.time * 1000).getUTCFullYear();
            return yr === 2017;
        });
        expect(yr2017Pts.length).toBeGreaterThan(100);
        const avg2017Score = yr2017Pts.reduce((s, p) => s + p.valueScore, 0) / yr2017Pts.length;
        expect(avg2017Score).toBeGreaterThanOrEqual(60);

        // Late 2026 (~$352, $8.98 EPS => 2.55% E/P vs 5.08% 10Y) scores Low Value (< 45)
        const late2026Pts = wsa.historyPoints.slice(-60);
        const avg2026Score = late2026Pts.reduce((s, p) => s + p.valueScore, 0) / late2026Pts.length;
        expect(avg2026Score).toBeLessThan(45);

        // 32d causal smoothing: max 5-trading-day jump stays well below 20 points (eliminates 20 -> 60 weekly flips)
        let max5dJump = 0;
        for (let i = 40; i < wsa.historyPoints.length; i += 1) {
            const jump = Math.abs(wsa.historyPoints[i]!.valueScore - wsa.historyPoints[i - 5]!.valueScore);
            if (jump > max5dJump) max5dJump = jump;
        }
        expect(max5dJump).toBeLessThan(12);
    });
});
