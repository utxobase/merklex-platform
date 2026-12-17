import { IncomingMessage, ServerResponse } from 'node:http';
import { Socket } from 'node:net';
import type { Express } from 'express';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { createMarketService } from '../src/market-service.js';
import type { DbClient, DbQueryResult, VerifiedUser } from '../src/types.js';

interface TestResponse {
    status: number;
    body: Record<string, any>;
}

async function invokeApp(
    app: Express,
    opts: { method?: string; url: string; headers?: Record<string, string>; body?: unknown },
): Promise<TestResponse> {
    return await new Promise((resolve, reject) => {
        const rawBody = opts.body !== undefined ? Buffer.from(JSON.stringify(opts.body)) : null;
        const headers: Record<string, string> = {};
        for (const [k, v] of Object.entries(opts.headers ?? {})) headers[k.toLowerCase()] = v;
        if (rawBody) {
            headers['content-type'] = 'application/json';
            headers['content-length'] = String(rawBody.byteLength);
        }

        const socket = new Socket();
        const req = new IncomingMessage(socket);
        req.method = opts.method ?? 'GET';
        req.url = opts.url;
        req.headers = headers;

        const chunks: Buffer[] = [];
        const res = new ServerResponse(req);
        res.write = ((chunk: Buffer | string) => {
            chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
            return true;
        }) as typeof res.write;
        res.end = ((chunk?: Buffer | string) => {
            if (chunk && typeof chunk !== 'function') chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
            const raw = Buffer.concat(chunks).toString('utf8');
            let parsed: Record<string, any> = {};
            try {
                parsed = raw ? (JSON.parse(raw) as Record<string, any>) : {};
            } catch {
                parsed = { raw };
            }
            resolve({ status: res.statusCode, body: parsed });
            return res;
        }) as typeof res.end;

        (app as unknown as (r: IncomingMessage, s: ServerResponse, next: (e?: unknown) => void) => void)(req, res, (err) => {
            if (err) reject(err);
        });

        queueMicrotask(() => {
            if (rawBody) req.push(rawBody);
            req.push(null);
        });
    });
}

function createMemoryPostgresMock(): DbClient {
    const users = new Map<string, { uid: string; email: string | null; display_name: string | null; photo_url: string | null; provider: string }>();
    const workspaces = new Map<string, { state_json: unknown; updated_at: string }>();
    const layouts = new Map<string, { id: string; user_uid: string; scope: string; name: string; state_json: unknown; meta_json: unknown; updated_at: number; is_active: boolean }>();
    const userData = new Map<string, { payload_json: unknown; updated_at: string }>();

    return {
        async query<T = Record<string, unknown>>(text: string, params: unknown[] = []): Promise<DbQueryResult<T>> {
            const sql = text.replace(/\s+/g, ' ').trim();
            if (sql.startsWith('CREATE TABLE') || sql.startsWith('CREATE INDEX')) {
                return { rows: [], rowCount: 0 };
            }
            if (sql === 'SELECT 1') {
                return { rows: [{ '?column?': 1 } as T], rowCount: 1 };
            }
            if (sql.startsWith('INSERT INTO users')) {
                const [uid, email, name, photoURL, provider] = params as [string, string | null, string | null, string | null, string];
                const existing = users.get(uid);
                users.set(uid, {
                    uid,
                    email: email ?? existing?.email ?? null,
                    display_name: name ?? existing?.display_name ?? null,
                    photo_url: photoURL ?? existing?.photo_url ?? null,
                    provider,
                });
                return { rows: [], rowCount: 1 };
            }
            if (sql.startsWith('SELECT uid, email, display_name, photo_url, provider FROM users')) {
                const row = users.get(String(params[0]));
                return { rows: row ? [row as T] : [], rowCount: row ? 1 : 0 };
            }
            if (sql.startsWith('UPDATE users')) {
                const [uid, name, photoURL] = params as [string, string | null, string | null];
                const existing = users.get(uid);
                if (!existing) return { rows: [], rowCount: 0 };
                const updated = {
                    ...existing,
                    display_name: name ?? existing.display_name,
                    photo_url: photoURL ?? existing.photo_url,
                };
                users.set(uid, updated);
                return { rows: [updated as T], rowCount: 1 };
            }
            if (sql.startsWith('SELECT state_json, updated_at FROM workspace_states')) {
                const key = `${params[0]}:${params[1]}`;
                const row = workspaces.get(key);
                return { rows: row ? [row as T] : [], rowCount: row ? 1 : 0 };
            }
            if (sql.startsWith('INSERT INTO workspace_states')) {
                const [uid, scope, stateRaw] = params as [string, string, string];
                const row = { state_json: JSON.parse(stateRaw), updated_at: new Date().toISOString() };
                workspaces.set(`${uid}:${scope}`, row);
                return { rows: [row as T], rowCount: 1 };
            }
            if (sql.startsWith('DELETE FROM workspace_states')) {
                workspaces.delete(`${params[0]}:${params[1]}`);
                return { rows: [], rowCount: 1 };
            }
            if (sql.startsWith('SELECT id, name, state_json, meta_json, updated_at, is_active FROM saved_layouts')) {
                const [uid, scope] = params as [string, string];
                const rows = [...layouts.values()]
                    .filter((r) => r.user_uid === uid && r.scope === scope)
                    .sort((a, b) => b.updated_at - a.updated_at);
                return { rows: rows as T[], rowCount: rows.length };
            }
            if (sql.startsWith('DELETE FROM saved_layouts WHERE user_uid = $1 AND scope = $2 AND id = $3')) {
                const [uid, scope, id] = params as [string, string, string];
                layouts.delete(`${uid}:${scope}:${id}`);
                return { rows: [], rowCount: 1 };
            }
            if (sql.startsWith('DELETE FROM saved_layouts WHERE user_uid = $1 AND scope = $2')) {
                const [uid, scope] = params as [string, string];
                for (const k of [...layouts.keys()]) {
                    if (k.startsWith(`${uid}:${scope}:`)) layouts.delete(k);
                }
                return { rows: [], rowCount: 1 };
            }
            if (sql.startsWith('UPDATE saved_layouts SET is_active = FALSE')) {
                const [uid, scope] = params as [string, string];
                for (const r of layouts.values()) {
                    if (r.user_uid === uid && r.scope === scope) r.is_active = false;
                }
                return { rows: [], rowCount: 1 };
            }
            if (sql.startsWith('UPDATE saved_layouts SET is_active = TRUE')) {
                const [uid, scope, id] = params as [string, string, string];
                const target = layouts.get(`${uid}:${scope}:${id}`);
                if (target) target.is_active = true;
                return { rows: [], rowCount: target ? 1 : 0 };
            }
            if (sql.startsWith('INSERT INTO saved_layouts')) {
                const [id, uid, scope, name, stateRaw, metaRaw, updatedAt, isActive] = params as [string, string, string, string, string, string, number, boolean];
                const row = {
                    id,
                    user_uid: uid,
                    scope,
                    name,
                    state_json: JSON.parse(stateRaw),
                    meta_json: JSON.parse(metaRaw),
                    updated_at: updatedAt,
                    is_active: isActive,
                };
                layouts.set(`${uid}:${scope}:${id}`, row);
                return { rows: [row as T], rowCount: 1 };
            }
            if (sql.startsWith('SELECT payload_json, updated_at FROM user_data')) {
                const row = userData.get(`${params[0]}:${params[1]}`);
                return { rows: row ? [row as T] : [], rowCount: row ? 1 : 0 };
            }
            if (sql.startsWith('INSERT INTO user_data')) {
                const [uid, ns, raw] = params as [string, string, string];
                const row = { payload_json: JSON.parse(raw), updated_at: new Date().toISOString() };
                userData.set(`${uid}:${ns}`, row);
                return { rows: [row as T], rowCount: 1 };
            }
            if (sql.startsWith('DELETE FROM user_data')) {
                userData.delete(`${params[0]}:${params[1]}`);
                return { rows: [], rowCount: 1 };
            }
            throw new Error(`Unhandled SQL in mock: ${sql}`);
        },
    };
}

describe('@merklex/backend API', () => {
    const testUser: VerifiedUser = {
        uid: 'firebase-user-123',
        email: 'trader@merklex.dev',
        name: 'Alex Trader',
        photoURL: null,
        provider: 'google',
    };

    it('reports health status even when Firebase/Postgres are unconfigured', async () => {
        const app = createApp({
            getDb: () => null,
            isFirebaseReady: () => false,
        });
        const health = await invokeApp(app, { url: '/api/health' });
        expect(health.status).toBe(200);
        expect(health.body.database).toBe('unconfigured');
        expect(health.body.firebaseConfigured).toBe(false);

        const protectedRes = await invokeApp(app, { url: '/api/auth/me' });
        expect(protectedRes.status).toBe(503);
        expect(protectedRes.body.code).toBe('FIREBASE_NOT_CONFIGURED');
    });

    it('verifies Firebase bearer token and persists workspace state, named layouts, and user data in Postgres', async () => {
        const db = createMemoryPostgresMock();
        const app = createApp({
            getDb: () => db,
            isFirebaseReady: () => true,
            verifyToken: async (token) => {
                if (token !== 'valid-firebase-token') throw new Error('Token expired');
                return testUser;
            },
        });

        const unauth = await invokeApp(app, { url: '/api/auth/me' });
        expect(unauth.status).toBe(401);

        const me = await invokeApp(app, {
            url: '/api/auth/me',
            headers: { Authorization: 'Bearer valid-firebase-token' },
        });
        expect(me.status).toBe(200);
        expect(me.body.user.email).toBe('trader@merklex.dev');
        expect(me.body.user.provider).toBe('google');

        // Workspace state round-trip
        const saveWs = await invokeApp(app, {
            method: 'PUT',
            url: '/api/workspace/vela-workspace',
            headers: { Authorization: 'Bearer valid-firebase-token' },
            body: { state: { version: 1, layout: '4', charts: [] } },
        });
        expect(saveWs.status).toBe(200);
        expect(saveWs.body.state.layout).toBe('4');

        const loadWs = await invokeApp(app, {
            url: '/api/workspace/vela-workspace',
            headers: { Authorization: 'Bearer valid-firebase-token' },
        });
        expect(loadWs.status).toBe(200);
        expect(loadWs.body.state.layout).toBe('4');

        // Multi-layout snapshot round-trip
        const putLayouts = await invokeApp(app, {
            method: 'PUT',
            url: '/api/layouts/vela-workspace',
            headers: { Authorization: 'Bearer valid-firebase-token' },
            body: {
                activeId: 'lay-1',
                layouts: [
                    {
                        id: 'lay-1',
                        name: 'Scalping Setup',
                        state: { version: 1, layout: '2v', charts: [] },
                        meta: { symbol: 'BTCUSDT', timeframe: '15' },
                        updatedAt: 1700000000000,
                    },
                ],
            },
        });
        expect(putLayouts.status).toBe(200);

        const getLayouts = await invokeApp(app, {
            url: '/api/layouts/vela-workspace',
            headers: { Authorization: 'Bearer valid-firebase-token' },
        });
        expect(getLayouts.status).toBe(200);
        expect(getLayouts.body.activeId).toBe('lay-1');
        expect(getLayouts.body.layouts).toHaveLength(1);
        expect(getLayouts.body.layouts[0].name).toBe('Scalping Setup');

        // User data namespaces (watchlist, scripts, alerts)
        const putData = await invokeApp(app, {
            method: 'PUT',
            url: '/api/user-data/my-scripts',
            headers: { Authorization: 'Bearer valid-firebase-token' },
            body: { payload: [{ id: 's1', name: 'EMA Cross', language: 'pine' }] },
        });
        expect(putData.status).toBe(200);

        const getData = await invokeApp(app, {
            url: '/api/user-data/my-scripts',
            headers: { Authorization: 'Bearer valid-firebase-token' },
        });
        expect(getData.status).toBe(200);
        expect(getData.body.payload[0].name).toBe('EMA Cross');
    });

    it('serves SEC EDGAR stocks universe, filings, XBRL financials, and stock bars', async () => {
        const fakeFetch: typeof fetch = async (input) => {
            const url = String(input);
            if (url.includes('company_tickers_exchange.json')) {
                return new Response(
                    JSON.stringify({
                        fields: ['cik', 'name', 'ticker', 'exchange'],
                        data: [
                            [320193, 'Apple Inc.', 'AAPL', 'Nasdaq'],
                            [789019, 'Microsoft Corp', 'MSFT', 'Nasdaq'],
                        ],
                    }),
                    { status: 200 },
                );
            }
            if (url.includes('/submissions/CIK0000320193.json')) {
                return new Response(
                    JSON.stringify({
                        name: 'Apple Inc.',
                        filings: {
                            recent: {
                                form: ['10-K', '4'],
                                filingDate: ['2026-11-01', '2026-10-15'],
                                reportDate: ['2026-09-30', '2026-10-14'],
                                accessionNumber: ['0000320193-26-000123', '0000320193-26-000100'],
                                primaryDocument: ['aapl-20260930.htm', 'form4.xml'],
                                primaryDocDescription: ['10-K Annual Report', 'Statement of Changes'],
                            },
                        },
                    }),
                    { status: 200 },
                );
            }
            if (url.includes('/companyfacts/CIK0000320193.json')) {
                return new Response(
                    JSON.stringify({
                        entityName: 'Apple Inc.',
                        facts: {
                            'us-gaap': {
                                Revenues: {
                                    units: {
                                        USD: [
                                            { fy: 2026, fp: 'FY', form: '10-K', start: '2025-09-28', end: '2026-09-30', filed: '2026-11-01', val: 410_000_000_000 },
                                            { fy: 2026, fp: 'FY', form: '10-K', start: '2024-09-29', end: '2025-09-30', filed: '2026-11-01', val: 390_000_000_000 },
                                            { fy: 2026, fp: 'FY', form: '10-K', start: '2023-10-01', end: '2024-09-30', filed: '2026-11-01', val: 380_000_000_000 },
                                        ],
                                    },
                                },
                                EarningsPerShareDiluted: {
                                    units: {
                                        'USD/shares': [
                                            // Comparative 3 years all inside the same 2026 10-K filing date!
                                            { fy: 2026, fp: 'FY', form: '10-K', start: '2023-10-01', end: '2024-09-28', filed: '2026-11-01', val: 6.09 },
                                            { fy: 2026, fp: 'FY', form: '10-K', start: '2024-09-29', end: '2025-09-27', filed: '2026-11-01', val: 7.46 },
                                            { fy: 2026, fp: 'FY', form: '10-K', start: '2025-09-28', end: '2026-09-26', filed: '2026-11-01', val: 8.98 },
                                        ],
                                    },
                                },
                                NetIncomeLoss: {
                                    units: {
                                        USD: [
                                            { fy: 2026, fp: 'FY', form: '10-K', start: '2025-09-28', end: '2026-09-30', filed: '2026-11-01', val: 105_000_000_000 },
                                        ],
                                    },
                                },
                            },
                        },
                    }),
                    { status: 200 },
                );
            }
            if (url.includes('v8/finance/chart/AAPL') || url.includes('v8/finance/chart/%5EGSPC')) {
                const isSpx = url.includes('%5EGSPC');
                const base = isSpx ? 5900 : 220;
                const ts = Array.from({ length: 12 }, (_, i) => 1730000000 + i * 86400);
                const closes = ts.map((_, i) => (i === ts.length - 1 && !isSpx ? 232.5 : base + i * (isSpx ? 12 : 1.1)));
                return new Response(
                    JSON.stringify({
                        chart: {
                            result: [
                                {
                                    meta: { regularMarketPrice: closes[closes.length - 1], chartPreviousClose: closes[closes.length - 2], exchangeName: 'NMS', currency: 'USD' },
                                    timestamp: ts,
                                    indicators: {
                                        quote: [
                                            {
                                                open: closes.map((c) => c - 0.5),
                                                high: closes.map((c) => c + 1.0),
                                                low: closes.map((c) => c - 1.2),
                                                close: closes,
                                                volume: closes.map(() => 42000000),
                                            },
                                        ],
                                    },
                                },
                            ],
                        },
                    }),
                    { status: 200 },
                );
            }
            if (url.includes('screener/stocks')) {
                return new Response(
                    JSON.stringify({
                        data: {
                            table: {
                                rows: [{ symbol: 'AAPL', name: 'Apple Inc.', lastsale: '$232.50', netchange: '+3.50', pctchange: '+1.53%', marketCap: '3,520,000,000,000' }],
                            },
                        },
                    }),
                    { status: 200 },
                );
            }
            if (url.includes('fredgraph.csv?id=FEDFUNDS')) {
                return new Response('observation_date,FEDFUNDS\n2026-10-01,4.58\n2026-11-01,4.33\n', { status: 200 });
            }
            if (url.includes('fredgraph.csv?id=DGS10')) {
                return new Response('observation_date,DGS10\n2017-06-15,2.16\n2026-11-28,4.92\n', { status: 200 });
            }
            if (url.includes('quote/AAPL/info')) {
                return new Response(
                    JSON.stringify({ data: { primaryData: { lastSalePrice: '$229.10', netChange: '-1.00', percentageChange: '-0.43%', volume: '30000000' } } }),
                    { status: 200 },
                );
            }
            if (url.includes('v8/finance/chart/%5ETNX')) {
                return new Response(
                    JSON.stringify({
                        chart: {
                            result: [
                                {
                                    meta: { regularMarketPrice: 50.8, chartPreviousClose: 50.2 },
                                    timestamp: [1733700000, 1733786400],
                                    indicators: { quote: [{ open: [50.2, 50.5], high: [50.6, 50.9], low: [50.0, 50.4], close: [50.2, 50.8], volume: [0, 0] }] },
                                },
                            ],
                        },
                    }),
                    { status: 200 },
                );
            }
            if (url.includes('daily-treasury-rates.csv')) {
                return new Response('Date,"1 Mo","2 Yr","10 Yr"\n12/08/2026,4.29,4.14,4.22\n', { status: 200 });
            }
            if (url.includes('calendar/economicevents')) {
                return new Response(
                    JSON.stringify({ data: { asOf: 'Wed, Dec 9, 2026', rows: [{ gmt: '13:30', country: 'US', eventName: 'CPI YoY', actual: '2.7%', consensus: '2.7%', previous: '2.6%' }] } }),
                    { status: 200 },
                );
            }
            if (url.includes('publicreporting.cftc.gov')) {
                return new Response(
                    JSON.stringify([{ market_and_exchange_names: 'E-MINI S&P 500', report_date_as_yyyy_mm_dd: '2026-12-01', open_interest_all: '2100000', asset_mgr_positions_long: '900000', asset_mgr_positions_short: '410000', lev_money_positions_long: '220000', lev_money_positions_short: '310000' }]),
                    { status: 200 },
                );
            }
            if (url.includes('quote/NVDA/chart')) {
                return new Response(
                    JSON.stringify({
                        data: {
                            chart: [
                                { x: 1_700_000_200_000, y: 120.0 },
                                { x: 1_700_000_260_000, y: 121.5 },
                                { x: 1_700_000_500_000, y: 123.0 },
                            ],
                        },
                    }),
                    { status: 200 },
                );
            }
            if (url.includes('assets.parqet.com/logos/symbol/AAPL')) {
                return new Response(new Uint8Array(256).fill(137), { status: 200, headers: { 'Content-Type': 'image/png' } });
            }
            return new Response('{}', { status: 404 });
        };

        const app = createApp({
            getDb: () => null,
            verifyToken: async () => ({ uid: 'u', email: 'u@example.com' }),
            isFirebaseReady: () => true,
            marketFetcher: fakeFetch,
        });

        const universe = await invokeApp(app, { url: '/api/market/stocks/universe' });
        expect(universe.status).toBe(200);
        expect(universe.body.stocks.map((s: { ticker: string }) => s.ticker)).toEqual(['AAPL', 'MSFT']);

        const filings = await invokeApp(app, { url: '/api/market/research/filings?ticker=NASDAQ:AAPL' });
        expect(filings.status).toBe(200);
        expect(filings.body.cik).toBe('0000320193');
        expect(filings.body.filings).toHaveLength(2);
        expect(filings.body.insiders).toHaveLength(1);
        expect(filings.body.filings[0].url).toContain('sec.gov/Archives/edgar/data/320193');

        const fin = await invokeApp(app, { url: '/api/market/research/financials?ticker=AAPL' });
        expect(fin.status).toBe(200);
        expect(fin.body.annual[0].revenue).toBe(410_000_000_000);
        expect(fin.body.annual[0].eps).toBeCloseTo(8.98, 2);
        expect(fin.body.annual[1].eps).toBeCloseTo(7.46, 2);
        expect(fin.body.annual[2].eps).toBeCloseTo(6.09, 2);
        expect(fin.body.kpis.eps).toBeCloseTo(8.98, 2);
        expect(fin.body.kpis.epsCagr3yPct).toBeGreaterThan(18);
        expect(fin.body.kpis.netMarginPct).toBeCloseTo(25.61, 1);

        const bars = await invokeApp(app, { url: '/api/market/stocks/bars?ticker=AAPL&tf=D' });
        expect(bars.status).toBe(200);
        expect(bars.body.bars).toHaveLength(12);
        expect(bars.body.bars[11].close).toBe(232.5);

        const spxBars = await invokeApp(app, { url: '/api/market/stocks/bars?ticker=SPX&tf=D' });
        expect(spxBars.status).toBe(200);
        expect(spxBars.body.bars).toHaveLength(12);

        const valuations = await invokeApp(app, { url: '/api/market/research/valuations' });
        expect(valuations.status).toBe(200);
        expect(Array.isArray(valuations.body.valuations)).toBe(true);
        const aaplVal = valuations.body.valuations.find((v: { ticker: string }) => v.ticker === 'AAPL');
        const spxVal = valuations.body.valuations.find((v: { ticker: string }) => v.ticker === 'SPX');
        expect(aaplVal?.fairValue).toBeGreaterThan(200);
        expect(spxVal?.assetType).toBe('index');

        const screener = await invokeApp(app, { url: '/api/market/research/screener' });
        expect(screener.status).toBe(200);
        expect(screener.body.equities[0].ticker).toBe('AAPL');
        expect(screener.body.equities[0].price).toBe(232.5);

        const macro = await invokeApp(app, { url: '/api/market/research/macro' });
        expect(macro.status).toBe(200);
        expect(macro.body.yieldCurve.yields[0].rate).toBe(4.29);
        const y10Row = macro.body.yieldCurve.yields.find((y: { tenor: string; rate: number }) => y.tenor === '10 Yr');
        const dgs10Row = macro.body.fred.find((f: { id: string; value: number }) => f.id === 'DGS10');
        expect(y10Row?.rate).toBeCloseTo(5.08, 2);
        expect(dgs10Row?.value).toBeCloseTo(5.08, 2);
        expect(macro.body.dgs10History.some((h: { date: string; value: number }) => h.date === '2017-06-15' && h.value === 2.16)).toBe(true);
        expect(macro.body.fred[0].value).toBe(4.33);

        // Live Yahoo regularMarketPrice (232.5) overrides older Nasdaq close (229.10)
        const quoteRes = await invokeApp(app, { url: '/api/market/stocks/quote?ticker=AAPL' });
        expect(quoteRes.status).toBe(200);
        expect(quoteRes.body.price).toBeCloseTo(232.5, 2);
        expect(macro.body.economicEvents[0].eventName).toBe('CPI YoY');
        expect(macro.body.cot[0].market).toBe('E-MINI S&P 500');

        const intraday5m = await invokeApp(app, { url: '/api/market/stocks/bars?ticker=NVDA&tf=5' });
        expect(intraday5m.status).toBe(200);
        expect(intraday5m.body.source).toBe('nasdaq');
        expect(intraday5m.body.bars.length).toBeGreaterThanOrEqual(2);
        expect(intraday5m.body.bars[0].high).toBe(121.5);

        const svc = createMarketService({ fetcher: fakeFetch });
        const logo = await svc.getLogoResponse('NASDAQ:AAPL');
        expect(logo.status).toBe(200);
        expect(logo.contentType).toBe('image/png');
        expect(logo.rawBody?.byteLength).toBe(256);
    });
});
