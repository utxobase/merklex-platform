// @vitest-environment jsdom
// Reproduces replay-on-date indicator loading issues across chunked history loads,
// deepened history seeks, and timeframe switches carrying an active replay.
import { describe, it, expect, afterEach, vi } from 'vitest';
import { PineEngine } from '@luxalgo/vela-pinets';
import { Vela } from '../src/index';
import type { IChartRenderer, RendererCapabilities, IndicatorRenderHandle, CrosshairEvent, ClickEvent, InputChangeEvent, VisibleRange } from '../src/core/ports/IChartRenderer';
import type { MarketDataFeed, BarRange } from '../src/core/ports/MarketDataFeed';
import type { MarketConfig, VelaTheme } from '../src/core/options';
import type { OHLCV } from '../src/core/model/ohlcv';
import type { Pane } from '../src/core/model/scene';
import type { IndicatorModel } from '../src/core/model/indicator';
import type { ScenePatch } from '../src/core/model/patch';
import type { InputValue } from '../src/core/model/inputs';
import type { Unsubscribe } from '../src/core/util/types';
import { PineScriptEngine } from '../src/core/engine/pine-engine';

const T0 = Date.now() - 2500 * 3_600_000;
const HOUR = 3_600_000;

function universe(total: number): OHLCV[] {
    return Array.from({ length: total }, (_, i) => ({
        time: T0 + i * HOUR,
        open: 100 + i,
        high: 101 + i,
        low: 99 + i,
        close: 100 + i,
        volume: 10,
    }));
}

class TrackingRenderer implements IChartRenderer {
    readonly capabilities: RendererCapabilities = {
        panes: true,
        paneManagement: false,
        fills: 'primitive',
        bgcolor: 'primitive',
        hline: 'native',
        markers: true,
        barcolor: 'approximated',
        perPointColor: true,
        drawings: true,
        userDrawings: false,
        tables: true,
        inputsUI: true,
    };
    readonly name = 'tracking';
    readonly features: readonly string[] = [];
    bars: OHLCV[] = [];
    models = new Map<string, IndicatorModel>();

    applyFeature(): void {}
    readFeature(): unknown { return undefined; }
    mount(): void {}
    setTheme(): void {}
    resize(): void {}
    destroy(): void {}
    setBars(bars: OHLCV[]): void {
        this.bars = [...bars];
    }
    updateBar(bar: OHLCV): void {
        const last = this.bars[this.bars.length - 1];
        if (last && last.time === bar.time) this.bars[this.bars.length - 1] = bar;
        else this.bars.push(bar);
    }
    setNativeData(): void {}
    ensurePane(_p: Pane): void {}
    removePane(): void {}
    mountIndicator(model: IndicatorModel): IndicatorRenderHandle {
        this.models.set(model.id, structuredClone(model));
        return { id: model.id };
    }
    updateIndicator(h: IndicatorRenderHandle, patch: ScenePatch): void {
        const model = this.models.get(h.id);
        if (!model || patch.kind !== 'value') return;
        for (const delta of patch.series) {
            const s = model.series.find((x) => x.id === delta.seriesId);
            if (s && delta.kind === 'points' && 'points' in s) {
                s.points = [...delta.points];
            }
        }
    }
    removeIndicator(h: IndicatorRenderHandle): void {
        this.models.delete(h.id);
    }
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

class GatedRangeFeed implements MarketDataFeed {
    readonly all: OHLCV[];
    gate: Promise<void> | null = null;
    progressive = false;

    constructor(total = 16000) {
        this.all = universe(total);
    }

    async load(cfg: MarketConfig): Promise<OHLCV[]> {
        return this.all.slice(-(cfg.bars ?? 500));
    }

    async loadProgressive(cfg: MarketConfig, onBatch: (bars: OHLCV[]) => void): Promise<OHLCV[] | null> {
        if (!this.progressive) return null;
        const target = cfg.bars ?? 500;
        const slice = this.all.slice(-target);
        onBatch(slice.slice(-200));
        if (this.gate) await this.gate;
        return slice;
    }

    async loadRange(_cfg: MarketConfig, range: BarRange): Promise<OHLCV[]> {
        if (this.gate) await this.gate;
        let out = this.all.filter((b) => (range.from == null || b.time >= range.from) && (range.to == null || b.time <= range.to));
        if (range.limit != null && out.length > range.limit) out = out.slice(-range.limit);
        return out;
    }

    subscribe(): Unsubscribe {
        return () => {};
    }
}

const EL = {} as unknown as HTMLElement;
const charts: Vela[] = [];
const flush = async (): Promise<void> => {
    for (let i = 0; i < 8; i += 1) await new Promise((r) => setTimeout(r, 10));
};

afterEach(() => {
    for (const c of charts.splice(0)) c.destroy();
});

describe('replay indicator loading', () => {
    it('loads classic native and Pine indicators immediately when replay cuts mid-backfill', async () => {
        const feed = new GatedRangeFeed(16000);
        let releaseBackfill!: () => void;
        feed.gate = new Promise<void>((resolve) => {
            releaseBackfill = resolve;
        });
        const renderer = new TrackingRenderer();
        const chart = new Vela(
            EL,
            { symbol: 'BTCUSDT', timeframe: '60', bars: 12000, live: true, volume: false },
            { renderer, engines: [new PineScriptEngine()], dataFeed: feed },
        );
        charts.push(chart);

        await chart.ready();
        // First 10000 bars are loaded while backfill of remaining 2000 bars is still pending.
        expect(renderer.bars.length).toBe(10000);

        const classic = chart.addNativeIndicator('sma');
        const pine = chart.addIndicator('//@version=5\nindicator("Test SMA", overlay=true)\nplot(ta.sma(close, 5), "SMA")');
        await flush();

        // Enter replay on a date inside the already-loaded bars while backfill is still blocked.
        const target = renderer.bars[499]!.time;
        await chart.replay.start({ from: target });
        await flush();

        expect(renderer.bars.length).toBe(500);
        expect(renderer.bars[renderer.bars.length - 1]!.time).toBe(target);

        const classicModel = renderer.models.get(classic.id);
        const pineModel = renderer.models.get(pine.id);
        const classicPts = classicModel?.series[0] && 'points' in classicModel.series[0] ? classicModel.series[0].points : [];
        const pinePts = pineModel?.series[0] && 'points' in pineModel.series[0] ? pineModel.series[0].points : [];

        expect(classicPts.length).toBe(500);
        expect(classicPts[classicPts.length - 1]!.time).toBe(target);
        expect(pinePts.length).toBe(500);
        expect(pinePts[pinePts.length - 1]!.time).toBe(target);

        releaseBackfill();
        await flush();
    });

    it('loads real PineEngine and classic indicators immediately when progressive backfill is in flight', async () => {
        const feed = new GatedRangeFeed(500);
        feed.progressive = true;
        let releaseBackfill!: () => void;
        feed.gate = new Promise<void>((resolve) => {
            releaseBackfill = resolve;
        });
        const renderer = new TrackingRenderer();
        const chart = new Vela(
            EL,
            { symbol: 'BTCUSDT', timeframe: '60', bars: 500, live: true, volume: false },
            { renderer, engines: [new PineEngine()], dataFeed: feed },
        );
        charts.push(chart);

        await chart.ready();
        expect(renderer.bars.length).toBe(200);

        const classic = chart.addNativeIndicator('sma');
        const pine = chart.addIndicator('//@version=5\nindicator("Pine SMA", overlay=true)\nplot(ta.sma(close, 5), "SMA")');
        await flush();

        const target = renderer.bars[99]!.time;
        await chart.replay.start({ from: target });

        await vi.waitFor(() => {
            const c = renderer.models.get(classic.id);
            const p = renderer.models.get(pine.id);
            const cPts = c?.series[0] && 'points' in c.series[0] ? c.series[0].points : [];
            const pPts = p?.series[0] && 'points' in p.series[0] ? p.series[0].points : [];
            expect(cPts.length).toBe(100);
            expect(pPts.length).toBe(100);
            expect(pPts[pPts.length - 1]!.time).toBe(target);
        });

        releaseBackfill();
        await flush();
    });

    it('loads real PineEngine indicator after replay deepens older history', async () => {
        const feed = new GatedRangeFeed(2500);
        const renderer = new TrackingRenderer();
        const chart = new Vela(
            EL,
            { symbol: 'BTCUSDT', timeframe: '60', bars: 200, live: true, volume: false },
            { renderer, engines: [new PineEngine()], dataFeed: feed },
        );
        charts.push(chart);

        await chart.ready();
        const pine = chart.addIndicator('//@version=5\nindicator("Pine SMA", overlay=true)\nplot(ta.sma(close, 5), "SMA")');
        await vi.waitFor(() => {
            const m = renderer.models.get(pine.id);
            const s = m?.series[0];
            expect(s && 'points' in s ? s.points.length : 0).toBe(200);
        });

        // Jump to an older date (600 bars older than current oldest bar)
        const olderTarget = renderer.bars[0]!.time - 600 * HOUR;
        await chart.replay.start({ from: olderTarget });

        await vi.waitFor(() => {
            const m = renderer.models.get(pine.id);
            const s = m?.series[0];
            const pts = s && 'points' in s ? s.points : [];
            expect(pts.length).toBeGreaterThan(0);
            expect(pts[pts.length - 1]!.time).toBe(olderTarget);
        });
    });

    it('loads indicators when carrying replay across a timeframe switch whose preload streams in chunks', async () => {
        const feed = new GatedRangeFeed(2500);
        const renderer = new TrackingRenderer();
        const chart = new Vela(
            EL,
            { symbol: 'BTCUSDT', timeframe: '60', bars: 300, live: true, volume: false },
            { renderer, engines: [new PineScriptEngine()], dataFeed: feed },
        );
        charts.push(chart);

        await chart.ready();
        const classic = chart.addNativeIndicator('sma');
        const pine = chart.addIndicator('//@version=5\nindicator("Carry SMA", overlay=true)\nplot(ta.sma(close, 5), "SMA")');
        await flush();

        // Start replay 1200h in the past (> 1000 SINGLE_LOAD_BARS when carried over to 30m -> backfill!)
        const olderTarget = Date.now() - 600 * HOUR;
        await chart.replay.start({ from: olderTarget });
        await flush();

        // Block subsequent backfill chunks during the timeframe switch so we inspect right after cut
        let releaseCarryBackfill!: () => void;
        feed.gate = new Promise<void>((resolve) => {
            releaseCarryBackfill = resolve;
        });

        await chart.setMarket({ timeframe: '30' });
        await flush();

        // Candles already cut at carried replay cursor
        expect(chart.replay.state.active).toBe(true);
        const classicModel = renderer.models.get(classic.id);
        const pineModel = renderer.models.get(pine.id);
        const classicPts = classicModel?.series[0] && 'points' in classicModel.series[0] ? classicModel.series[0].points : [];
        const pinePts = pineModel?.series[0] && 'points' in pineModel.series[0] ? pineModel.series[0].points : [];

        expect(classicPts.length).toBe(renderer.bars.length);
        expect(pinePts.length).toBe(renderer.bars.length);

        releaseCarryBackfill();
        await flush();
    });
});
