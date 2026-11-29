// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';

(globalThis as { CSS?: unknown }).CSS ??= { escape: (v: string) => v };

import { Vela } from '../src/index';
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
});
