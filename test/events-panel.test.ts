// @vitest-environment jsdom
// Events right-sidebar panel: sits below News in the sidebar, displays upcoming BTC expiries,
// FOMC/macro releases, and US stock earnings, filters by scope & category, sorts by time, and parses live Nasdaq earnings.
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

(globalThis as { CSS?: unknown }).CSS ??= { escape: (v: string) => v };
(globalThis as { ResizeObserver?: unknown }).ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
};

import { VelaWorkspace } from '../src/workspace/VelaWorkspace';
import { registerWatchlistPanel } from '../src/widget/watchlist';
import { registerPineEditorPanel } from '../src/widget/pine-editor-panel';
import { registerNewsPanel } from '../src/widget/news';
import {
    EVENTS_AI_REFRESH_INTERVAL_MS,
    buildScheduledEvents,
    parseDeribitExpiries,
    parseForexFactoryEvents,
    parseGeminiEvents,
    parseNasdaqEarnings,
    registerEventsPanel,
    type EconomicEvent,
} from '../src/widget/events';

function makeMemoryStorage(): Storage {
    const map = new Map<string, string>();
    return {
        get length() {
            return map.size;
        },
        clear() {
            map.clear();
        },
        getItem(k: string) {
            return map.has(k) ? map.get(k)! : null;
        },
        key(index: number) {
            return [...map.keys()][index] ?? null;
        },
        removeItem(k: string) {
            map.delete(k);
        },
        setItem(k: string, v: string) {
            map.set(k, String(v));
        },
    };
}

beforeAll(() => {
    Element.prototype.animate ??= (() => ({ cancel() {}, finish() {}, addEventListener() {} })) as unknown as Element['animate'];
});

beforeEach(() => {
    vi.stubGlobal('localStorage', makeMemoryStorage());
});

const disposers: Array<() => void> = [];
afterEach(() => {
    for (const off of disposers.splice(0)) off();
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    document.body.replaceChildren();
    document.head.replaceChildren();
});

const flush = (): Promise<void> => new Promise((r) => setTimeout(r, 20));

describe('Events calendar data helpers', () => {
    it('builds upcoming BTC expiries, FOMC decision, and stock earnings relative to now', () => {
        const now = Date.UTC(2026, 10, 27, 9, 0, 0);
        const list = buildScheduledEvents(now);
        expect(list.some((e) => e.category === 'expiries' && e.btc)).toBe(true);
        expect(list.some((e) => e.category === 'macro' && /FOMC/i.test(e.title) && e.time > now)).toBe(true);
        expect(list.some((e) => e.category === 'earnings' && e.symbol === 'NASDAQ:NVDA')).toBe(true);
    });

    it('parses Nasdaq public earnings calendar rows cleanly', () => {
        const parsed = parseNasdaqEarnings(
            {
                data: {
                    rows: [
                        { symbol: 'AAPL', name: 'Apple Inc.', epsForecast: '$2.35', marketCap: '$3.5T', time: 'time-after-hours' },
                        { symbol: 'NVDA', name: 'NVIDIA Corp.', epsForecast: '$0.89', marketCap: '$3.4T', time: 'time-pre-market' },
                    ],
                },
            },
            '2026-12-01',
        );
        expect(parsed).toHaveLength(2);
        expect(parsed[0]).toMatchObject({ symbol: 'AAPL', category: 'earnings', impact: 'high' });
        expect(parsed[1]!.subtitle).toContain('Est EPS $0.89');
    });

    it('parses Forex Factory live calendar JSON and Deribit BTC option expiries', () => {
        const ff = parseForexFactoryEvents([
            {
                title: 'Core PCE Price Index m/m',
                country: 'USD',
                date: '2026-11-27T08:30:00-05:00',
                impact: 'High',
                forecast: '0.3%',
                previous: '0.3%',
            },
            {
                title: 'Bank Holiday',
                country: 'NZD',
                date: '2026-11-27T00:00:00Z',
                impact: 'Holiday',
            },
        ]);
        expect(ff).toHaveLength(2);
        expect(ff[0]).toMatchObject({
            title: 'Core PCE Price Index m/m',
            category: 'macro',
            impact: 'high',
            btc: true,
        });
        expect(ff[0]!.subtitle).toContain('Exp 0.3% · Prev 0.3%');

        const expTs = Date.UTC(2026, 10, 28, 8, 0, 0);
        const deribit = parseDeribitExpiries(
            { result: [{ expiration_timestamp: expTs }, { expiration_timestamp: expTs }] },
            Date.UTC(2026, 10, 27, 8, 0, 0),
        );
        expect(deribit).toHaveLength(1);
        expect(deribit[0]).toMatchObject({ category: 'expiries', btc: true, symbol: 'BTCUSDT', time: expTs });
    });
});

describe('Right sidebar Events panel', () => {
    it('places events directly under news, filters BTC / Major only / category, and clicks through to chart symbol', async () => {
        const now = Date.now();
        const fixture: EconomicEvent[] = [
            {
                id: 'btc-exp',
                title: 'Deribit BTC monthly options expiry',
                subtitle: '08:00 UTC expiring',
                category: 'expiries',
                impact: 'high',
                btc: true,
                symbol: 'BTCUSDT',
                time: now + 3_600_000,
            },
            {
                id: 'fomc',
                title: 'FOMC rate decision',
                subtitle: 'Exp 4% · Prev 4%',
                category: 'macro',
                impact: 'high',
                btc: true,
                time: now + 86_400_000,
            },
            {
                id: 'nvda-earn',
                title: 'NVIDIA (NVDA) quarterly earnings',
                subtitle: 'Est EPS $0.89',
                category: 'earnings',
                impact: 'medium',
                symbol: 'NVDA',
                time: now + 172_800_000,
            },
        ];

        disposers.push(
            registerWatchlistPanel(),
            registerPineEditorPanel(),
            registerNewsPanel({ pollIntervalMs: 0, fetchFeed: async () => [] }),
            registerEventsPanel({ fetchEvents: async () => fixture }),
        );

        const host = document.createElement('div');
        document.body.append(host);
        const ws = new VelaWorkspace(host, {
            layout: '1',
            layoutMode: 'desktop',
            sidebar: true,
            symbol: 'mock:BTCUSDT',
            providers: { mock: () => ({ getBars: async () => [] }) },
        });
        disposers.push(() => ws.destroy());

        const root = host.querySelector<HTMLElement>('.vela-workspace')!;
        const topBtns = [...root.querySelectorAll<HTMLButtonElement>('.vela-sidebar [data-section="top"] .vela-sidebar-btn')];
        expect(topBtns.map((b) => b.dataset.id)).toEqual(['watchlist', 'pineEditor', 'news', 'events']);

        const eventsBtn = topBtns[3]!;
        expect(eventsBtn.querySelector('svg')?.getAttribute('width')).toBe('1em');
        eventsBtn.click();
        await flush();

        const panel = root.querySelector<HTMLElement>('.vela-panel-events')!;
        expect(panel.hidden).toBe(false);
        const rows = () => [...panel.querySelectorAll<HTMLElement>('.vela-ev-row')];
        expect(rows()).toHaveLength(3);

        // BTC scope keeps BTC expiry and BTC-impacting FOMC, drops NVDA earnings
        panel.querySelector<HTMLButtonElement>('.vela-ev-scope[data-scope="btc"]')!.click();
        expect(rows()).toHaveLength(2);

        // Major only scope keeps only high-impact events
        panel.querySelector<HTMLButtonElement>('.vela-ev-scope[data-scope="major"]')!.click();
        expect(rows()).toHaveLength(2);
        expect(rows().every((r) => r.dataset.impact === 'high')).toBe(true);

        // All markets + Earnings category filters to NVDA and clicking row loads NVDA on chart
        panel.querySelector<HTMLButtonElement>('.vela-ev-scope[data-scope="all"]')!.click();
        panel.querySelector<HTMLButtonElement>('.vela-ev-cat[data-cat="earnings"]')!.click();
        expect(rows()).toHaveLength(1);
        expect(rows()[0]!.textContent).toContain('NVIDIA');
        rows()[0]!.click();
        expect(ws.active.symbol).toContain('NVDA');

        // UTC/Local toggle flips label cleanly
        const tzBtn = panel.querySelector<HTMLButtonElement>('.vela-ev-tz')!;
        expect(tzBtn.textContent).toBe('UTC');
        tzBtn.click();
        expect(tzBtn.textContent).toBe('Local');
    });

    it('updates events via Gemini AI and schedules automatic refreshes every 6 hours', async () => {
        expect(EVENTS_AI_REFRESH_INTERVAL_MS).toBe(6 * 60 * 60 * 1000);
        vi.useFakeTimers();
        const baseNow = Date.UTC(2026, 11, 6, 12, 0, 0);
        vi.setSystemTime(baseNow);

        localStorage.setItem('vela-gemini-api-key-v1', 'AIzaEventsKey123');
        let callCount = 0;
        const genMock = vi.fn(async ({ now }: { apiKey: string; model: string; now: number }) => {
            callCount += 1;
            const iso = new Date(now + callCount * 3_600_000).toISOString();
            return [
                '```json',
                JSON.stringify([
                    {
                        title: `AI Catalyst Wave #${callCount}`,
                        subtitle: 'Gemini live calendar update',
                        category: 'macro',
                        impact: 'high',
                        btc: true,
                        symbol: 'BTCUSDT',
                        time: iso,
                    },
                ]),
                '```',
            ].join('\n');
        });

        // Standalone parser test too.
        const parsed = parseGeminiEvents(
            '```json\n[{"title":"CPI Release","subtitle":"Exp 2.5%","category":"macro","impact":"high","btc":true,"time":"2026-12-08T13:30:00Z"}]\n```',
            baseNow,
        );
        expect(parsed).toHaveLength(1);
        expect(parsed[0]).toMatchObject({ title: 'CPI Release', category: 'macro', impact: 'high', btc: true });

        disposers.push(
            registerWatchlistPanel(),
            registerPineEditorPanel(),
            registerNewsPanel({ pollIntervalMs: 0, fetchFeed: async () => [] }),
            registerEventsPanel({
                fetchEvents: async () => [],
                generateGeminiEvents: genMock,
            }),
        );

        const host = document.createElement('div');
        document.body.append(host);
        const ws = new VelaWorkspace(host, {
            layout: '1',
            layoutMode: 'desktop',
            sidebar: true,
            symbol: 'mock:BTCUSDT',
            providers: { mock: () => ({ getBars: async () => [] }) },
        });
        disposers.push(() => ws.destroy());

        // Let initial mount load run under fake timers.
        await vi.advanceTimersByTimeAsync(20);
        expect(genMock).toHaveBeenCalledTimes(1);

        const root = host.querySelector<HTMLElement>('.vela-workspace')!;
        root.querySelector<HTMLButtonElement>('.vela-sidebar-btn[data-id="events"]')!.click();
        await vi.advanceTimersByTimeAsync(20);

        // Cache hit within 6 hours -> still 1 Gemini call even after opening panel.
        expect(genMock).toHaveBeenCalledTimes(1);
        const panel = root.querySelector<HTMLElement>('.vela-panel-events')!;
        expect(panel.textContent).toContain('AI Catalyst Wave #1');
        expect(panel.querySelector('.vela-ev-live')?.textContent).toBe('Gemini AI · 6h sync');

        // Advancing 6 hours automatically triggers Gemini AI update #2.
        await vi.advanceTimersByTimeAsync(EVENTS_AI_REFRESH_INTERVAL_MS);
        expect(genMock).toHaveBeenCalledTimes(2);
        expect(panel.textContent).toContain('AI Catalyst Wave #2');

        // Clicking manual refresh button triggers an immediate Gemini refresh #3.
        panel.querySelector<HTMLButtonElement>('.vela-ev-refresh')!.click();
        await vi.advanceTimersByTimeAsync(20);
        expect(genMock).toHaveBeenCalledTimes(3);
        expect(panel.textContent).toContain('AI Catalyst Wave #3');
    });
});
