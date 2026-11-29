// @vitest-environment jsdom
import { describe, it, expect, beforeAll, afterEach } from 'vitest';

(globalThis as { CSS?: unknown }).CSS ??= { escape: (v: string) => v };
(globalThis as { ResizeObserver?: unknown }).ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
};

import { VelaWorkspace } from '../src/workspace/VelaWorkspace';
import { clearSavedLayouts, listSavedLayouts } from '../src/widget/saved-layouts';
import { clearMyScripts } from '../src/widget/my-scripts';
import { PineEngine } from '@luxalgo/vela-pinets';
import type { OHLCV } from '../src/plugin';
import type { BarRange } from '../src/core/ports/MarketDataFeed';

beforeAll(() => {
    Element.prototype.animate ??= (() => ({ cancel() {}, finish() {}, addEventListener() {} })) as unknown as Element['animate'];
});

const HOUR = 3_600_000;
const BASE_TIME = 1_700_000_000_000;

function makeBars(count: number, startIdx = 0): OHLCV[] {
    return Array.from({ length: count }, (_, i) => {
        const idx = startIdx + i;
        return {
            time: BASE_TIME + idx * HOUR,
            open: 100 + idx * 0.5,
            high: 102 + idx * 0.5,
            low: 98 + idx * 0.5,
            close: 101 + idx * 0.5,
            volume: 1000 + idx,
        };
    });
}

const disposers: Array<() => void> = [];
afterEach(() => {
    for (const off of disposers.splice(0)) off();
    clearSavedLayouts();
    clearSavedLayouts('vela-widget');
    clearSavedLayouts('vela-workspace');
    clearMyScripts();
    if (typeof localStorage !== 'undefined' && typeof localStorage.clear === 'function') localStorage.clear();
    document.body.replaceChildren();
});

describe('multi-layout save & full session restore', () => {
    it('saves multiple named chart layouts from the topbar Save dropdown and loads, updates, renames, and deletes them', async () => {
        const store = new Map<string, string>();
        const storage = {
            get: (k: string) => store.get(k) ?? null,
            set: (k: string, v: string) => { store.set(k, v); },
            remove: (k: string) => { store.delete(k); },
        };
        const bars = makeBars(80);
        const scopeKey = 'test-multi-layouts';
        clearSavedLayouts(scopeKey);

        const host = document.createElement('div');
        document.body.append(host);
        const ws = new VelaWorkspace(host, {
            layout: '1',
            layoutMode: 'desktop',
            symbol: 'mock:BTCUSDT',
            timeframe: '60',
            providers: {
                mock: () => ({
                    getBars: async () => bars,
                }),
            },
            engines: { pine: () => new PineEngine() },
            defaultLanguage: 'pine',
            volume: false,
            persist: scopeKey,
            storage,
        });
        disposers.push(() => {
            ws.destroy();
            clearSavedLayouts(scopeKey);
        });
        await ws.cells()[0]!.chart.ready();

        // Setup 1: 1-cell BTCUSDT with drawing + custom viewport + light theme
        const c1Range = { from: bars[10]!.time, to: bars[40]!.time };
        ws.cells()[0]!.chart.setVisibleRange(c1Range);
        ws.cells()[0]!.chart.drawings.add('trendline', {
            anchors: [
                { time: bars[15]!.time, price: 110 },
                { time: bars[30]!.time, price: 120 },
            ],
        });
        ws.setTheme('light');

        const caret = host.querySelector<HTMLButtonElement>('.vela-widget-save-caret')!;
        expect(caret).not.toBeNull();
        caret.click();

        const pop = document.querySelector<HTMLElement>('.vela-save-layouts-pop')!;
        expect(pop).not.toBeNull();
        const input = pop.querySelector<HTMLInputElement>('.vela-sl-input')!;
        const saveNewBtn = pop.querySelector<HTMLButtonElement>('.vela-sl-save-new')!;

        input.value = 'BTC Swing';
        saveNewBtn.click();
        expect(listSavedLayouts(scopeKey).map((l) => l.name)).toEqual(['BTC Swing']);

        // Setup 2: Switch to 2h grid, SOLUSDT, add horizontal line, dark theme -> Save as second layout
        ws.setLayout('2h');
        await ws.cells()[0]!.chart.setMarket({ symbol: 'mock:SOLUSDT', timeframe: '240' });
        ws.cells()[0]!.chart.drawings.clear();
        ws.cells()[0]!.chart.drawings.add('hline', {
            anchors: [{ time: bars[50]!.time, price: 125 }],
        });
        ws.setTheme('dark');

        input.value = 'Multi Dual';
        saveNewBtn.click();
        expect(listSavedLayouts(scopeKey).map((l) => l.name)).toEqual(['Multi Dual', 'BTC Swing']);

        // Load back "BTC Swing" from the saved layouts list
        const rows = [...pop.querySelectorAll<HTMLElement>('.vela-sl-row')];
        const btcRow = rows.find((r) => r.textContent?.includes('BTC Swing'))!;
        btcRow.querySelector<HTMLButtonElement>('.vela-sl-load')!.click();
        await new Promise((r) => setTimeout(r, 80));

        expect(ws.layout.id).toBe('1');
        expect(ws.cells()[0]!.symbol).toBe('mock:BTCUSDT');
        expect(ws.cells()[0]!.chart.drawings.all()).toHaveLength(1);
        expect(ws.cells()[0]!.chart.drawings.all()[0]!.type).toBe('trendline');
        expect(ws.getState().ext?.['vela.theme']).toBe('light');

        // Reopen popover, verify clicking topbar Save updates active layout "BTC Swing"
        ws.cells()[0]!.chart.drawings.add('hline', {
            anchors: [{ time: bars[25]!.time, price: 118 }],
        });
        host.querySelector<HTMLButtonElement>('.vela-widget-save')!.click();
        expect(listSavedLayouts(scopeKey).find((l) => l.name === 'BTC Swing')?.meta.drawingCount).toBe(2);

        // Rename & Delete via popover UI
        caret.click();
        const pop2 = document.querySelector<HTMLElement>('.vela-save-layouts-pop')!;
        const multiRow = [...pop2.querySelectorAll<HTMLElement>('.vela-sl-row')].find((r) => r.textContent?.includes('Multi Dual'))!;
        multiRow.querySelector<HTMLButtonElement>('.vela-sl-rename')!.click();
        const renameInput = pop2.querySelector<HTMLInputElement>('.vela-sl-rename-form .vela-sl-input')!;
        renameInput.value = 'Multi Grid Pro';
        renameInput.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
        expect(listSavedLayouts(scopeKey).some((l) => l.name === 'Multi Grid Pro')).toBe(true);

        const renamedRow = [...pop2.querySelectorAll<HTMLElement>('.vela-sl-row')].find((r) => r.textContent?.includes('Multi Grid Pro'))!;
        renamedRow.querySelector<HTMLButtonElement>('.vela-sl-delete')!.click();
        expect(listSavedLayouts(scopeKey).map((l) => l.name)).toEqual(['BTC Swing']);
    });

    it('persists drawings, renderer config, and backfills older visibleRange where the user left off across reloads', async () => {
        const store = new Map<string, string>();
        const storage = {
            get: (k: string) => store.get(k) ?? null,
            set: (k: string, v: string) => { store.set(k, v); },
            remove: (k: string) => { store.delete(k); },
        };
        const scopeKey = 'test-reopen-left-off';
        const fullHistory = makeBars(120, 0);
        const recentHead = fullHistory.slice(80); // initially serves only 40 recent bars (indices 80..119)

        const providerFactory = () => ({
            getBars: async (_symbol: string, _tf: string, range: BarRange) => {
                if (range.to != null) {
                    return fullHistory.filter((b) => b.time <= range.to!).slice(-(range.limit ?? 100));
                }
                return recentHead;
            },
        });

        // Session 1: customize canvas background gradient + logScale + drawing + scrolled older range (bars 20..50)
        const host1 = document.createElement('div');
        document.body.append(host1);
        const ws1 = new VelaWorkspace(host1, {
            layout: '1',
            layoutMode: 'desktop',
            symbol: 'mock:BTCUSDT',
            timeframe: '60',
            bars: 40,
            providers: { mock: providerFactory },
            persist: scopeKey,
            storage,
            volume: false,
        });
        await ws1.cells()[0]!.chart.ready();

        ws1.cells()[0]!.chart.renderer.applyConfig({
            canvas: { backgroundType: 'gradient', gridVertStyle: 'dashed', gridOpacity: 0.7 },
            priceScale: { log: true },
        });
        ws1.cells()[0]!.chart.drawings.add('trendline', {
            anchors: [
                { time: fullHistory[25]!.time, price: 112 },
                { time: fullHistory[45]!.time, price: 122 },
            ],
        });

        // Simulate user having scrolled back into older history (bars 20..50) before closing
        const savedDoc = ws1.getState();
        savedDoc.charts[0]!.visibleRange = { from: fullHistory[20]!.time, to: fullHistory[50]!.time };
        ws1.destroy();
        storage.set(scopeKey, JSON.stringify(savedDoc));

        // Session 2: reopen from persisted storage — should backfill older history & restore visibleRange + drawings + config
        const host2 = document.createElement('div');
        document.body.append(host2);
        const ws2 = new VelaWorkspace(host2, {
            layout: '1',
            layoutMode: 'desktop',
            providers: { mock: providerFactory },
            persist: scopeKey,
            storage,
            volume: false,
        });
        disposers.push(() => ws2.destroy());
        await ws2.cells()[0]!.chart.ready();

        const loadedBars = ws2.cells()[0]!.chart.exportData()!.bars;
        expect(loadedBars[0]!.time).toBeLessThanOrEqual(fullHistory[20]!.time);
        expect(ws2.cells()[0]!.chart.drawings.all()).toHaveLength(1);
        expect(ws2.cells()[0]!.chart.drawings.all()[0]!.anchors[0]!.time).toBe(fullHistory[25]!.time);

        const cfg = ws2.cells()[0]!.chart.renderer.getConfig() as {
            canvas: { backgroundType: string; gridVertStyle: string; gridOpacity: number };
            priceScale: { log: boolean };
        };
        expect(cfg.canvas.backgroundType).toBe('gradient');
        expect(cfg.canvas.gridVertStyle).toBe('dashed');
        expect(cfg.priceScale.log).toBe(true);
        expect(ws2.getState().charts[0]!.visibleRange).toEqual({ from: fullHistory[20]!.time, to: fullHistory[50]!.time });
    });
});
