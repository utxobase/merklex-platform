// @vitest-environment jsdom
import { describe, it, expect, beforeAll, afterEach } from 'vitest';

(globalThis as { CSS?: unknown }).CSS ??= { escape: (v: string) => v };
(globalThis as { ResizeObserver?: unknown }).ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
};

import { VelaWorkspace } from '../src/workspace/VelaWorkspace';
import { registerBuiltinLayouts } from '../src/workspace/layouts';
import { encodeState, decodeState } from '../src/workspace/persist';
import type { ChartConfig } from '../src/renderers/native/core/chartConfig';
import type { IndicatorHandle } from '../src/core/IndicatorHandle';

beforeAll(() => {
    registerBuiltinLayouts();
    Element.prototype.animate ??= (() => ({ cancel() {}, finish() {}, addEventListener() {} })) as unknown as Element['animate'];
});

const live: VelaWorkspace[] = [];
afterEach(() => {
    for (const ws of live.splice(0)) ws.destroy();
});

const SAMPLE_BARS = Array.from({ length: 30 }, (_, i) => ({
    time: 1_700_000_000_000 + i * 3_600_000,
    open: 100 + i,
    high: 105 + i,
    low: 95 + i,
    close: 102 + i,
    volume: 1000,
}));

function mountWorkspace(opts: Record<string, unknown>): { host: HTMLElement; ws: VelaWorkspace } {
    const host = document.createElement('div');
    document.body.append(host);
    const ws = new VelaWorkspace(host, { persist: false, data: SAMPLE_BARS, ...opts } as never);
    live.push(ws);
    return { host, ws };
}

function nativeTypes(ws: VelaWorkspace, cellId: string): string[] {
    return ws
        .cell(cellId)!
        .chart.indicators()
        .filter((h) => h.nativeType !== undefined)
        .map((h) => h.nativeType!);
}

function findNative(ws: VelaWorkspace, cellId: string, type: string): IndicatorHandle | undefined {
    return ws
        .cell(cellId)!
        .chart.indicators()
        .find((h) => h.nativeType === type);
}

describe('workspace layout sync: indicators & all other sync modes', () => {
    it('exposes Indicators alongside Symbol, Interval, Crosshair, and Style in the topbar Layout Sync section', () => {
        const { host, ws } = mountWorkspace({ layout: '2h', volume: false });
        const layoutBtn = host.querySelector<HTMLButtonElement>('.vela-widget-style[aria-label*="Layout"]')!;
        layoutBtn.click();

        const rows = [...host.querySelectorAll<HTMLButtonElement>('.vela-lp-sync-row')];
        const labels = rows.map((r) => r.querySelector('.vela-lp-label')?.textContent);
        expect(labels).toEqual(['Symbol', 'Interval', 'Crosshair', 'Style', 'Indicators']);

        const indRow = rows.find((r) => r.querySelector('.vela-lp-label')?.textContent === 'Indicators')!;
        expect(indRow.getAttribute('aria-checked')).toBe('false');

        // Put an indicator on the primary chart (c1) before turning Indicators sync ON
        ws.cell('c1')!.addNative('rsi');
        expect(nativeTypes(ws, 'c2')).toEqual([]);

        indRow.click();
        expect(ws.sync.get('indicators')).toBe(true);
        const updatedIndRow = [...host.querySelectorAll<HTMLButtonElement>('.vela-lp-sync-row')].find(
            (r) => r.querySelector('.vela-lp-label')?.textContent === 'Indicators',
        )!;
        expect(updatedIndRow.getAttribute('aria-checked')).toBe('true');
        expect(nativeTypes(ws, 'c2')).toEqual(['rsi']);

        // Toggle off stops propagation
        updatedIndRow.click();
        expect(ws.sync.get('indicators')).toBeUndefined();
        ws.cell('c1')!.addNative('ema');
        expect(nativeTypes(ws, 'c2')).toEqual(['rsi']);
    });

    it('syncs native indicator additions, input changes, visibility toggles, and removals across multi-layout peers', () => {
        const { ws } = mountWorkspace({ layout: '3l', volume: false, sync: { indicators: true } });

        // Add RSI + EMA on active/primary chart c1
        ws.cell('c1')!.addNative('rsi');
        ws.cell('c1')!.addNative('ema');
        expect(nativeTypes(ws, 'c2')).toEqual(['rsi', 'ema']);
        expect(nativeTypes(ws, 'c3')).toEqual(['rsi', 'ema']);

        // Input edit propagates
        const c1Rsi = findNative(ws, 'c1', 'rsi')!;
        c1Rsi.setInputs({ length: 21 });
        expect(findNative(ws, 'c2', 'rsi')!.inputValues().length).toBe(21);
        expect(findNative(ws, 'c3', 'rsi')!.inputValues().length).toBe(21);

        // Visibility hide/show propagates
        c1Rsi.setVisible(false);
        expect(findNative(ws, 'c2', 'rsi')!.visible).toBe(false);
        expect(findNative(ws, 'c3', 'rsi')!.visible).toBe(false);
        c1Rsi.setVisible(true);
        expect(findNative(ws, 'c2', 'rsi')!.visible).toBe(true);

        // Removing an indicator propagates without entering peer undo history
        c1Rsi.remove();
        expect(nativeTypes(ws, 'c2')).toEqual(['ema']);
        expect(nativeTypes(ws, 'c3')).toEqual(['ema']);
    });

    it('syncs custom script indicators and script updates in place', async () => {
        const { ws } = mountWorkspace({ layout: '2h', volume: false, sync: { indicators: true } });

        const added = ws.cell('c1')!.addExternalIndicator({
            name: 'My Custom Signal',
            script: '//@version=5\nindicator("My Custom Signal", overlay=true)\nperiod = input.int(10, "Period")\nplot(ta.sma(close, period))',
            language: 'pine',
            inputs: { period: 14 },
        });
        expect(added).not.toBeNull();
        expect(ws.cell('c2')!.instances).toHaveLength(1);
        expect(ws.cell('c2')!.instances[0]!.entry.name).toBe('My Custom Signal');
        expect(ws.cell('c2')!.instances[0]!.values?.inputs?.period).toBe(14);
        await new Promise<void>((resolve) => {
            const h = ws.cell('c2')!.instances[0]!.handle!;
            if (h.inputs.length > 0) resolve();
            else h.on('ready', () => resolve());
        });
        expect(ws.cell('c2')!.instances[0]!.handle!.inputValues().period).toBe(14);

        const res = await ws.cell('c1')!.updateExternalIndicator(added!.id, {
            name: 'My Custom Signal v2',
            script: '//@version=5\nindicator("My Custom Signal v2", overlay=true)\nplot(open)',
            language: 'pine',
        });
        expect(res.ok).toBe(true);
        expect(ws.cell('c2')!.instances).toHaveLength(1);
        expect(ws.cell('c2')!.instances[0]!.entry.name).toBe('My Custom Signal v2');
        expect(ws.cell('c2')!.instances[0]!.entry.script).toContain('plot(open)');
    });

    it('aligns newly created cells when expanding layout with indicators, symbol, and timeframe sync enabled', () => {
        const { ws } = mountWorkspace({
            layout: '1',
            volume: false,
            sync: { symbol: true, timeframe: true, indicators: true },
        });

        ws.cell('c1')!.setSymbol('ETHUSDT');
        ws.cell('c1')!.setTimeframe('15');
        ws.cell('c1')!.addNative('macd');

        ws.setLayout('4l');
        for (const id of ['c2', 'c3', 'c4']) {
            expect(ws.cell(id)!.symbol).toBe('ETHUSDT');
            expect(ws.cell(id)!.requestedTimeframe).toBe('15');
            expect(nativeTypes(ws, id)).toEqual(['macd']);
        }
    });

    it('respects named sync groups for indicators and persists sync.indicators in state codec', () => {
        const { ws } = mountWorkspace({
            layout: '4',
            volume: false,
            sync: { indicators: { c1: 'g1', c2: 'g1', c3: 'g2' } },
        });

        ws.cell('c1')!.addNative('rsi');
        expect(nativeTypes(ws, 'c2')).toEqual(['rsi']);
        expect(nativeTypes(ws, 'c3')).toEqual([]);
        expect(nativeTypes(ws, 'c4')).toEqual([]);

        const raw = encodeState(ws.getState());
        const decoded = decodeState(raw);
        expect(decoded?.sync?.indicators).toEqual({ c1: 'g1', c2: 'g1', c3: 'g2' });
    });

    it('verifies Symbol, Interval, Crosshair, and Style (including canvas & watermark prefs) sync across peers', () => {
        const { ws } = mountWorkspace({
            layout: '2h',
            volume: false,
            sync: { symbol: true, timeframe: true, crosshair: true, style: true },
        });

        // Symbol + Interval
        ws.cell('c1')!.setSymbol('SOLUSDT');
        ws.cell('c1')!.setTimeframe('240');
        expect(ws.cell('c2')!.symbol).toBe('SOLUSDT');
        expect(ws.cell('c2')!.requestedTimeframe).toBe('240');

        // Style (canvas + candles + watermark position/opacity/size)
        ws.cell('c1')!.chart.renderer.applyConfig({
            candles: { upColor: '#ea580c' },
            canvas: { backgroundType: 'gradient', gridOpacity: 0.4, gridWidth: 2 },
        });
        ws.cell('c1')!.setWatermarkPosition('top-left');
        ws.cell('c1')!.setWatermarkOpacity(0.25);
        ws.cell('c1')!.setWatermarkSize('lg');

        const c2Cfg = ws.cell('c2')!.chart.renderer.getConfig() as ChartConfig;
        expect(c2Cfg.candles.upColor).toBe('#ea580c');
        expect(c2Cfg.canvas.backgroundType).toBe('gradient');
        expect(c2Cfg.canvas.gridOpacity).toBe(0.4);
        expect(c2Cfg.canvas.gridWidth).toBe(2);
        expect(ws.cell('c2')!.statusPrefs()).toMatchObject({
            watermarkPosition: 'top-left',
            watermarkOpacity: 0.25,
            watermarkSize: 'lg',
        });

        // Crosshair propagation hook
        let ghostCalls = 0;
        let lastTime: number | null = null;
        const origExt = ws.cell('c2')!.chart.renderer.setExternalCrosshair.bind(ws.cell('c2')!.chart.renderer);
        ws.cell('c2')!.chart.renderer.setExternalCrosshair = (time, price) => {
            ghostCalls += 1;
            lastTime = time;
            return origExt(time, price);
        };
        const listeners: Array<(e: { time: number | null; price: number | null; paneKind: string | null }) => void> = [];
        ws.cell('c1')!.chart.renderer.onCrosshairMove((e) => {
            for (const fn of listeners) fn(e as never);
        });
        // Direct renderer emit check via internal workspace callback path
        (ws as unknown as { propagateCrosshair: (id: string, time: number | null, price: number | null) => void }).propagateCrosshair(
            'c1',
            1_700_000_000_000,
            50_000,
        );
        expect(ghostCalls).toBe(1);
        expect(lastTime).toBe(1_700_000_000_000);
    });
});
