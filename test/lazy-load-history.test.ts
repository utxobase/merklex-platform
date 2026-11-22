import { describe, it, expect } from 'vitest';
import { Vela } from '../src/index';
import type { IChartRenderer, RendererCapabilities, VisibleRange } from '../src/core/ports/IChartRenderer';
import type { MarketDataFeed, BarRange } from '../src/core/ports/MarketDataFeed';
import type { MarketConfig } from '../src/core/options';
import type { OHLCV } from '../src/core/model/ohlcv';
import type { Unsubscribe } from '../src/core/util/types';

const HOUR = 3_600_000;
const T0 = 1_700_000_000_000;

class FakeRenderer implements IChartRenderer {
    readonly capabilities: RendererCapabilities = {
        panes: true,
        paneManagement: false,
        fills: 'primitive',
        bgcolor: 'primitive',
        hline: 'native',
        markers: true,
        barcolor: 'approximated',
        perPointColor: true,
        drawings: false,
        userDrawings: false,
        tables: false,
        inputsUI: false,
    };
    readonly name = 'fake';
    readonly features: readonly string[] = [];
    bars: OHLCV[] = [];
    viewportCb: ((r: VisibleRange) => void) | null = null;

    applyFeature(): void {}
    readFeature(): unknown { return undefined; }
    mount(): void {}
    setTheme(): void {}
    resize(): void {}
    destroy(): void {}
    setBars(bars: OHLCV[]): void { this.bars = [...bars]; }
    updateBar(bar: OHLCV): void {
        const last = this.bars[this.bars.length - 1];
        if (last && last.time === bar.time) this.bars[this.bars.length - 1] = bar;
        else this.bars.push(bar);
    }
    ensurePane(): void {}
    removePane(): void {}
    mountIndicator(): { id: string } { return { id: 'ind' }; }
    updateIndicator(): void {}
    removeIndicator(): void {}
    setIndicatorInputs(): void {}
    onInputChange(): Unsubscribe { return () => {}; }
    onRemoveIndicator(): Unsubscribe { return () => {}; }
    onCrosshairMove(): Unsubscribe { return () => {}; }
    onClick(): Unsubscribe { return () => {}; }
    getVisibleRange(): VisibleRange | null { return null; }
    setVisibleRange(): void {}
    onViewportChange(cb: (r: VisibleRange) => void): Unsubscribe {
        this.viewportCb = cb;
        return () => { this.viewportCb = null; };
    }
}

class RangeFeed implements MarketDataFeed {
    allBars: OHLCV[] = [];
    loadRangeCalls: BarRange[] = [];

    constructor() {
        // Generate 2000 hourly bars
        for (let i = 0; i < 2000; i += 1) {
            const time = T0 + i * HOUR;
            this.allBars.push({ time, open: 100, high: 110, low: 90, close: 105, volume: 10 });
        }
    }

    async load(cfg: MarketConfig): Promise<OHLCV[]> {
        const count = cfg.bars ?? 200;
        return this.allBars.slice(-count);
    }

    async loadRange(_cfg: MarketConfig, range: BarRange): Promise<OHLCV[]> {
        this.loadRangeCalls.push({ ...range });
        let out = this.allBars;
        if (range.to != null) out = out.filter((b) => b.time <= range.to!);
        if (range.from != null) out = out.filter((b) => b.time >= range.from!);
        if (range.limit != null && out.length > range.limit) out = out.slice(-range.limit);
        return out;
    }

    subscribe(): Unsubscribe { return () => {}; }
}

describe('lazy load historical candles', () => {
    it('automatically lazy loads older candles when viewport approaches the oldest candle', async () => {
        const feed = new RangeFeed();
        const renderer = new FakeRenderer();
        const chart = new Vela(
            {} as HTMLElement,
            { symbol: 'BTCUSDT', timeframe: '60', bars: 200, lazyHistory: true, volume: false, live: false },
            { renderer, dataFeed: feed },
        );

        await chart.ready();
        expect(renderer.bars.length).toBe(200);
        const initialOldest = renderer.bars[0]!.time;

        // Simulate scrolling left: viewport approaches the beginning of loaded history
        expect(renderer.viewportCb).toBeTruthy();
        renderer.viewportCb!({ from: initialOldest, to: initialOldest + 50 * HOUR });

        // Wait a tick for lazyLoadOlderHistory to fetch and prepend
        await new Promise((r) => setTimeout(r, 50));

        // Older bars were prepended
        expect(renderer.bars.length).toBeGreaterThan(200);
        expect(renderer.bars[0]!.time).toBeLessThan(initialOldest);
        expect(feed.loadRangeCalls.length).toBeGreaterThan(0);

        chart.destroy();
    });
});
