// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';

(globalThis as { CSS?: unknown }).CSS ??= { escape: (v: string) => v };
(globalThis as { ResizeObserver?: unknown }).ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
};

import { Vela } from '../src/index';
import { BinanceProvider } from '../src/data/providers/binance/BinanceProvider';
import { MultiProviderFeed } from '../src/data/MultiProviderFeed';
import { BarStore } from '../src/data/BarStore';
import type { IChartRenderer, IndicatorRenderHandle, RendererCapabilities, VisibleRange } from '../src/core/ports/IChartRenderer';
import type { MarketDataFeed, BarRange } from '../src/core/ports/MarketDataFeed';
import type { MarketConfig } from '../src/core/options';
import type { OHLCV } from '../src/core/model/ohlcv';
import type { IndicatorModel } from '../src/core/model/indicator';
import type { Unsubscribe } from '../src/core/util/types';
import { BarReplayBar } from '../src/widget/bar-replay';
import { WorkspaceReplay } from '../src/workspace/WorkspaceReplay';

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const T0 = Date.UTC(2024, 0, 1);

const flush = async (): Promise<void> => {
    for (let i = 0; i < 8; i += 1) await new Promise((r) => setTimeout(r, 0));
};

function makeSeries(tf: string | undefined, days = 40): OHLCV[] {
    const step = tf === 'D' ? DAY : tf === '15' ? 15 * MIN : tf === '5' ? 5 * MIN : HOUR;
    const total = Math.floor((days * DAY) / step);
    return Array.from({ length: total }, (_, i) => ({
        time: T0 + i * step,
        open: 100 + i,
        high: 101 + i,
        low: 99 + i,
        close: 100.5 + i,
        volume: 10,
    }));
}

class ProgressiveFeed implements MarketDataFeed {
    progressiveCalls = 0;
    async load(cfg: MarketConfig): Promise<OHLCV[]> {
        const all = makeSeries(cfg.timeframe);
        return all.slice(-(cfg.bars ?? 500));
    }
    async loadProgressive(
        cfg: MarketConfig,
        onSnapshot: (bars: OHLCV[]) => void,
        _opts?: { signal?: AbortSignal },
    ): Promise<OHLCV[] | null> {
        this.progressiveCalls += 1;
        const all = makeSeries(cfg.timeframe);
        // Snapshot 1: newest 100 bars only (strictly in the future relative to a 10-day-old replay cursor)
        onSnapshot(all.slice(-100));
        await new Promise((r) => setTimeout(r, 10));
        // Snapshot 2: deeper bars reaching past the replay cursor
        const requested = cfg.bars ?? 500;
        const full = all.slice(-requested);
        onSnapshot(full);
        return full;
    }
    async loadRange(cfg: MarketConfig, range: BarRange): Promise<OHLCV[]> {
        return makeSeries(cfg.timeframe).filter(
            (b) => (range.from == null || b.time >= range.from) && (range.to == null || b.time < range.to),
        );
    }
    subscribe(): Unsubscribe {
        return () => {};
    }
}

class SpyRenderer implements IChartRenderer {
    readonly capabilities: RendererCapabilities = {
        panes: true, paneManagement: false, fills: 'primitive', bgcolor: 'primitive', hline: 'native',
        markers: true, barcolor: 'approximated', perPointColor: true, drawings: true, userDrawings: false, tables: true, inputsUI: true,
    };
    readonly name = 'spy';
    readonly features: readonly string[] = [];
    bars: OHLCV[] = [];
    setBarsCalls: OHLCV[][] = [];
    applyFeature(): void {}
    readFeature(): unknown { return undefined; }
    mount(): void {}
    setTheme(): void {}
    resize(): void {}
    destroy(): void {}
    setBars(bars: OHLCV[]): void {
        this.bars = [...bars];
        this.setBarsCalls.push([...bars]);
    }
    updateBar(bar: OHLCV): void {
        const last = this.bars[this.bars.length - 1];
        if (last && last.time === bar.time) this.bars[this.bars.length - 1] = bar;
        else this.bars.push(bar);
    }
    setNativeData(): void {}
    ensurePane(): void {}
    removePane(): void {}
    mountIndicator(m: IndicatorModel): IndicatorRenderHandle { return { id: m.id }; }
    updateIndicator(): void {}
    removeIndicator(): void {}
    setIndicatorInputs(): void {}
    setIndicatorVisible(): void {}
    onInputChange(): Unsubscribe { return () => {}; }
    onRemoveIndicator(): Unsubscribe { return () => {}; }
    onCrosshairMove(): Unsubscribe { return () => {}; }
    onClick(): Unsubscribe { return () => {}; }
    getVisibleRange(): VisibleRange | null { return null; }
    setVisibleRange(): void {}
    onViewportChange(): Unsubscribe { return () => {}; }
}

const cleanup: Array<() => void> = [];
afterEach(() => {
    for (const fn of cleanup.splice(0)) fn();
    document.body.innerHTML = '';
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

describe('Replay pause/resume and higher-to-lower timeframe fixes', () => {
    it('never flashes uncut future bars when transitioning from higher timeframe (1D) to lower timeframe (15m) over loadProgressive', async () => {
        const feed = new ProgressiveFeed();
        const renderer = new SpyRenderer();
        const chart = new Vela(
            document.createElement('div'),
            { symbol: 'BTCUSDT', timeframe: 'D', bars: 40, live: false, volume: false },
            { renderer, dataFeed: feed },
        );
        cleanup.push(() => chart.destroy());
        await chart.ready();

        // Start replay on 1D at day 10 (leaving 30 days hidden)
        const cutDay = T0 + 10 * DAY;
        await chart.replay.start({ from: cutDay });
        expect(chart.replay.state.cursorTime).toBe(cutDay);

        const revealedEnd = cutDay + DAY;
        renderer.setBarsCalls.length = 0;

        // Transition from 1D -> 15m (uses progressive load snapshot pipeline)
        await chart.setMarket({ timeframe: '15' });
        await flush();

        expect(feed.progressiveCalls).toBeGreaterThan(0);
        expect(chart.replay.state.active).toBe(true);
        // Every non-empty setBars call during/after transition must respect the replay cut (no future candle leak!)
        const nonEmptyPaints = renderer.setBarsCalls.filter((call) => call.length > 0);
        expect(nonEmptyPaints.length).toBeGreaterThan(0);
        for (const call of nonEmptyPaints) {
            expect(call[call.length - 1]!.time).toBeLessThan(revealedEnd);
        }
        expect(renderer.bars[renderer.bars.length - 1]!.time).toBe(revealedEnd - 15 * MIN);
    });

    it('pauses and resumes cleanly via button click, Spacebar even after slider focus, and recovers after replay ends', async () => {
        const feed = new ProgressiveFeed();
        const renderer = new SpyRenderer();
        const chart = new Vela(
            document.createElement('div'),
            { symbol: 'BTCUSDT', timeframe: '60', bars: 120, live: false, volume: false },
            { renderer, dataFeed: feed },
        );
        cleanup.push(() => chart.destroy());
        await chart.ready();

        const host = document.createElement('div');
        document.body.append(host);
        const replay = new WorkspaceReplay({
            cells: () => [{ id: 'c1', chart }],
            activeId: () => 'c1',
            onCells: () => () => undefined,
        });
        cleanup.push(() => replay.destroy());

        const bar = new BarReplayBar(host, { replay, cells: () => [{ id: 'c1', chart, host }] });
        cleanup.push(() => bar.destroy());
        await bar.open();

        expect(replay.state.active).toBe(true);
        expect(replay.state.playing).toBe(false);

        const playBtn = bar.el.querySelector<HTMLButtonElement>('.vela-bar-replay-btn[aria-label="Play"]')!;
        expect(playBtn).toBeTruthy();

        // Play via click -> pauses via click -> resumes via Spacebar while slider has focus
        playBtn.click();
        expect(replay.state.playing).toBe(true);

        const pauseBtn = bar.el.querySelector<HTMLButtonElement>('.vela-bar-replay-btn[aria-label="Pause"]')!;
        expect(pauseBtn).toBeTruthy();
        pauseBtn.click();
        expect(replay.state.playing).toBe(false);

        const slider = bar.el.querySelector<HTMLInputElement>('.vela-bar-replay-slider')!;
        slider.focus();
        slider.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', bubbles: true, cancelable: true }));
        expect(replay.state.playing).toBe(true);

        // Keyup does NOT double-toggle
        slider.dispatchEvent(new KeyboardEvent('keyup', { code: 'Space', bubbles: true, cancelable: true }));
        expect(replay.state.playing).toBe(true);

        // Spacebar pauses cleanly
        document.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', bubbles: true, cancelable: true }));
        expect(replay.state.playing).toBe(false);

        // If replay finished / stopped while bar stayed visible, clicking Play auto-restarts and plays
        replay.stop();
        expect(replay.state.active).toBe(false);
        playBtn.click();
        await flush();
        expect(replay.state.active).toBe(true);
        expect(replay.state.playing).toBe(true);
        replay.pause();
        expect(replay.state.playing).toBe(false);
    });

    it('aligns carried lower-timeframe cells in WorkspaceReplay and supports pause/play across the transition', async () => {
        const feed1 = new ProgressiveFeed();
        const feed2 = new ProgressiveFeed();
        const renderer1 = new SpyRenderer();
        const renderer2 = new SpyRenderer();
        const chart1 = new Vela(
            document.createElement('div'),
            { symbol: 'BTCUSDT', timeframe: '60', bars: 400, live: false, volume: false },
            { renderer: renderer1, dataFeed: feed1 },
        );
        const chart2 = new Vela(
            document.createElement('div'),
            { symbol: 'BTCUSDT', timeframe: 'D', bars: 40, live: false, volume: false },
            { renderer: renderer2, dataFeed: feed2 },
        );
        cleanup.push(() => chart1.destroy(), () => chart2.destroy());
        await Promise.all([chart1.ready(), chart2.ready()]);

        const replay = new WorkspaceReplay({
            cells: () => [
                { id: 'c1', chart: chart1 },
                { id: 'c2', chart: chart2 },
            ],
            activeId: () => 'c1',
            onCells: () => () => undefined,
        });
        cleanup.push(() => replay.destroy());

        const host = document.createElement('div');
        document.body.append(host);
        const bar = new BarReplayBar(host, {
            replay,
            cells: () => [
                { id: 'c1', chart: chart1, host },
                { id: 'c2', chart: chart2, host },
            ],
        });
        cleanup.push(() => bar.destroy());

        const startAt = T0 + 10 * DAY;
        await replay.start({ from: startAt });
        replay.play();
        expect(replay.state.playing).toBe(true);

        // Transition cell 2 from 1D -> 15m while workspace replay is playing
        renderer2.setBarsCalls.length = 0;
        const transition = chart2.setMarket({ timeframe: '15' });
        await new Promise((r) => setTimeout(r, 2));

        // Pause and resume while loadProgressive is mid-flight
        replay.pause();
        expect(replay.state.playing).toBe(false);
        replay.play();
        expect(replay.state.playing).toBe(true);

        await transition;
        await flush();

        expect(replay.state.playing).toBe(true);
        const cursor1 = replay.state.cursorTime!;
        expect(cursor1).not.toBeNull();
        expect(chart2.replay.state.active).toBe(true);
        const lastCell2Bar = renderer2.bars[renderer2.bars.length - 1]!;
        expect(lastCell2Bar.time).toBeLessThan(cursor1 + HOUR);
        expect(lastCell2Bar.time).toBeGreaterThanOrEqual(cursor1);

        replay.pause();
        expect(replay.state.playing).toBe(false);
        replay.play();
        expect(replay.state.playing).toBe(true);
        replay.pause();
        expect(replay.state.playing).toBe(false);
    });

    it('shifts replay smoothly from 5m down to 3m, 2m, and 1m across deep (>25k 1m bars), 2m string, 429 retry, and stop-mid-carry cases', async () => {
        const nowMs = Date.UTC(2025, 0, 25, 12, 3, 20);
        vi.spyOn(Date, 'now').mockReturnValue(nowMs);
        const ivMs: Record<string, number> = {
            '1m': MIN,
            '3m': 3 * MIN,
            '5m': 5 * MIN,
            '15m': 15 * MIN,
            '1h': HOUR,
        };
        let klineCallCount = 0;
        vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
            const u = new URL(String(input));
            if (u.pathname.endsWith('/ping')) return new Response('{}', { status: 200 });
            if (u.pathname.endsWith('/exchangeInfo')) {
                return new Response(JSON.stringify({
                    symbols: [{ symbol: 'BTCUSDT', status: 'TRADING', baseAsset: 'BTC', quoteAsset: 'USDT', filters: [{ filterType: 'PRICE_FILTER', tickSize: '0.01' }] }],
                }), { status: 200 });
            }
            if (u.pathname.endsWith('/klines')) {
                klineCallCount += 1;
                // Simulate a transient 429 on one chunk to verify retry resilience
                if (klineCallCount === 4) {
                    return new Response('rate limited', { status: 429, headers: { 'retry-after': '0' } });
                }
                const iv = u.searchParams.get('interval') ?? '1m';
                const step = ivMs[iv] ?? MIN;
                const limit = Math.min(Number(u.searchParams.get('limit') ?? 500), 1000);
                const endParam = u.searchParams.get('endTime');
                const maxOpen = Math.floor(nowMs / step) * step;
                let endOpen = endParam != null ? Math.floor(Number(endParam) / step) * step : maxOpen;
                if (endOpen > maxOpen) endOpen = maxOpen;
                const firstOpen = endOpen - (limit - 1) * step;
                const rows: unknown[] = [];
                for (let t = firstOpen; t <= endOpen && rows.length < limit; t += step) {
                    rows.push([t, '100', '101', '99', '100.5', '10', t + step - 1]);
                }
                return new Response(JSON.stringify(rows), { status: 200 });
            }
            return new Response('[]', { status: 404 });
        }));

        // Verify '2m' timeframe alias works cleanly on BinanceProvider
        const twoMinBars = await new BinanceProvider().getBars('BTCUSDT', '2m', { limit: 10 });
        expect(twoMinBars).toHaveLength(10);

        const store = new BarStore();
        const feed = new MultiProviderFeed(store);
        await feed.registerProvider('binance', new BinanceProvider());
        const renderer = new SpyRenderer();

        const chart = new Vela(
            document.createElement('div'),
            { symbol: 'BTCUSDT', timeframe: '5', bars: 5000, live: false, volume: false },
            { renderer, dataFeed: feed },
        );
        cleanup.push(() => chart.destroy());
        await chart.ready();

        // Deep replay point: 25 days ago (>25k 1m bars)
        await chart.setMarket({ timeframe: '15', bars: 5000 });
        const deepFrom = Math.floor((nowMs - 25 * DAY) / (5 * MIN)) * (5 * MIN);
        await chart.replay.start({ from: deepFrom });
        await chart.setMarket({ timeframe: '5', bars: 5000 });
        await flush();
        expect(chart.replay.state.active).toBe(true);

        // Shift 5m -> 3m -> 2m -> 1m at 25 days ago: immediate non-empty cut + pre-cut context
        for (const tf of ['3', '2', '1']) {
            await chart.setMarket({ timeframe: tf, bars: 5000 });
            expect(renderer.bars.length).toBeGreaterThanOrEqual(400);
            expect(chart.replay.state.active).toBe(true);
            expect(chart.replay.state.cursorTime).not.toBeNull();
        }

        // Stopping replay mid-carry restores a non-empty chart instead of leaving 0 bars
        const origLoadRange = feed.loadRange.bind(feed);
        let releaseGate!: () => void;
        const gate = new Promise<void>((r) => { releaseGate = r; });
        vi.spyOn(feed, 'load').mockResolvedValueOnce(twoMinBars);
        vi.spyOn(feed, 'loadRange').mockImplementationOnce(async (cfg, range) => {
            await gate;
            return origLoadRange(cfg, range);
        });
        const pendingSwitch = chart.setMarket({ timeframe: '5', bars: 5000 });
        chart.replay.stop();
        releaseGate();
        await pendingSwitch;
        await flush();
        expect(chart.replay.state.active).toBe(false);
        expect(renderer.bars.length).toBeGreaterThan(0);
    });

    it('keeps play/pause button node stable and pauses/resumes cleanly at 20x speed', async () => {
        const feed = new ProgressiveFeed();
        const renderer = new SpyRenderer();
        const chart = new Vela(
            document.createElement('div'),
            { symbol: 'BTCUSDT', timeframe: '60', bars: 120, live: false, volume: false },
            { renderer, dataFeed: feed },
        );
        cleanup.push(() => chart.destroy());
        await chart.ready();

        const host = document.createElement('div');
        host.className = 'vela-ui';
        document.body.append(host);
        const replay = new WorkspaceReplay({
            cells: () => [{ id: 'c1', chart }],
            activeId: () => 'c1',
            onCells: () => () => undefined,
        });
        cleanup.push(() => replay.destroy());

        const bar = new BarReplayBar(host, { replay, cells: () => [{ id: 'c1', chart, host }] });
        cleanup.push(() => bar.destroy());
        await bar.open();

        // Select 20x (50ms) from the speed menu
        const speedBtn = bar.el.querySelector<HTMLButtonElement>('.vela-bar-replay-speed')!;
        speedBtn.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0 }));
        speedBtn.click();
        await flush();
        const item20x = host.querySelector<HTMLElement>('[data-slot~="dropdown-menu-item"][data-vei-id="20"]');
        expect(item20x).toBeTruthy();
        item20x!.click();
        await flush();
        expect(speedBtn.textContent).toBe('20x');

        // Spacebar resumes playback at 20x even right after picking from the speed menu
        document.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', bubbles: true, cancelable: true }));
        expect(replay.state.playing).toBe(true);
        expect(replay.state.intervalMs).toBe(50);

        const playBtn = bar.el.querySelector<HTMLButtonElement>('.vela-bar-replay-btn[aria-label="Pause"]')!;
        const pauseIcon = playBtn.firstElementChild;
        expect(pauseIcon).toBeTruthy();

        // Wait through multiple 50ms replay ticks; the icon node must not be replaced mid-playback
        await new Promise((r) => setTimeout(r, 170));
        expect(playBtn.firstElementChild).toBe(pauseIcon);

        // Clicking Pause stops playback; clicking again resumes at 20x
        playBtn.click();
        expect(replay.state.playing).toBe(false);
        expect(playBtn.getAttribute('aria-label')).toBe('Play');

        playBtn.click();
        expect(replay.state.playing).toBe(true);
        expect(replay.state.intervalMs).toBe(50);

        replay.pause();
        expect(replay.state.playing).toBe(false);
    });
});
