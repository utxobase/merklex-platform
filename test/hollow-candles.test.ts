// @vitest-environment jsdom
// Hollow candlesticks (`priceStyle: 'hollow'`): Canvas2D hollow/filled rendering rules,
// independent full customizable config block (`config.hollow`), Topbar picker & right-click
// settings flows, and SettingsDialog `symbol.style.hollow` section.
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

(globalThis as { CSS?: unknown }).CSS ??= { escape: (v: string) => v };
(globalThis as { ResizeObserver?: unknown }).ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
};

import { VelaWorkspace } from '../src/workspace/VelaWorkspace';
import { priceStyleApplies } from '../src/chart-types/applicability';
import { priceStyleMessage } from '../src/chart-types/labels';
import { Canvas2dBackend } from '../src/renderers/native/backend/Canvas2dBackend';
import { SceneGraph } from '../src/renderers/native/core/SceneGraph';
import { CoordinateSystem } from '../src/renderers/native/core/CoordinateSystem';
import { DARK_THEME } from '../src/core/theme';
import { bodyItems } from '../src/widget/context-menu-model';
import { createTranslator } from '../src/plugin';

beforeAll(() => {
    Element.prototype.animate ??= (() => ({ cancel() {}, finish() {}, addEventListener() {} })) as unknown as Element['animate'];
});

const disposers: Array<() => void> = [];
afterEach(() => {
    for (const off of disposers.splice(0)) off();
    vi.restoreAllMocks();
    document.body.replaceChildren();
    document.head.replaceChildren();
});

const settle = (): Promise<void> => new Promise((r) => setTimeout(r, 40));

describe('Hollow candlesticks', () => {
    it('registers label and OHLC applicability, and paints hollow up bodies vs filled down bodies in Canvas2D', () => {
        expect(createTranslator({ locale: 'en' }).t(priceStyleMessage('hollow'))).toBe('Hollow candles');
        expect(priceStyleApplies('hollow', { ohlc: false })).toBe(false);
        expect(priceStyleApplies('hollow', { ohlc: true })).toBe(true);

        const fills: Array<{ style: string }> = [];
        const strokes: Array<{ style: string }> = [];
        const state = { fillStyle: '', strokeStyle: '' };
        const fakeCtx = {
            direction: 'ltr',
            setTransform() {},
            save() {},
            restore() {},
            clearRect() {},
            beginPath() {},
            rect() {},
            clip() {},
            moveTo() {},
            lineTo() {},
            stroke() {},
            fill() {},
            createLinearGradient: () => ({ addColorStop() {} }),
            set fillStyle(v: string) {
                state.fillStyle = v;
            },
            get fillStyle() {
                return state.fillStyle;
            },
            set strokeStyle(v: string) {
                state.strokeStyle = v;
            },
            get strokeStyle() {
                return state.strokeStyle;
            },
            fillRect() {
                fills.push({ style: state.fillStyle });
            },
            strokeRect() {
                strokes.push({ style: state.strokeStyle });
            },
        } as unknown as CanvasRenderingContext2D;

        const backend = new Canvas2dBackend();
        backend.mount({ width: 400, height: 200, getContext: () => fakeCtx } as unknown as HTMLCanvasElement);

        const scene = new SceneGraph();
        scene.showGrid = false;
        scene.priceStyle = 'hollow';
        scene.style.hollow = {
            upColor: '#11aa55',
            downColor: '#ee3344',
            bodyVisible: true,
            borderVisible: true,
            borderUpColor: null,
            borderDownColor: null,
            wickVisible: true,
            wickUpColor: null,
            wickDownColor: null,
            colorByPrevClose: true,
        };
        // Bar 0: close > open (hollow), Bar 1: close < open AND close > prev.close (filled, painted in upColor!)
        scene.bars = [
            { time: 1_700_000_000_000, open: 100, high: 112, low: 98, close: 108 },
            { time: 1_700_000_060_000, open: 120, high: 122, low: 109, close: 110 },
        ];
        const pane = scene.ensurePane('price', 'price', 0, 3);
        pane.bounds = { top: 0, height: 200 };
        pane.scale = { min: 90, max: 130 };

        const coords = new CoordinateSystem();
        coords.setSize(400, 200, 1);
        coords.setBars(scene.bars.map((b) => b.time));
        coords.setViewport({ barSpacing: 20, rightOffset: 1 });

        backend.render(scene, coords, DARK_THEME);

        // Bar 0 is hollow (no fillRect), Bar 1 is filled; because bar 1 closed above bar 0 close (110 > 108) with colorByPrevClose=true, fill is upColor.
        expect(fills).toHaveLength(1);
        expect(fills[0]!.style).toBe('#11aa55');
        // Both bars have crisp borders.
        expect(strokes).toHaveLength(2);
    });

    it('appears in Topbar picker, persists independent hollow config, and opens its own customizable settings on right-click', async () => {
        const host = document.createElement('div');
        document.body.append(host);
        const ws = new VelaWorkspace(host, {
            layout: '1',
            layoutMode: 'desktop',
            symbol: 'mock:BTCUSDT',
            providers: { mock: () => ({ getBars: async () => [] }) },
        });
        disposers.push(() => ws.destroy());
        await settle();

        const root = host.querySelector<HTMLElement>('.vela-workspace')!;

        // 1. Verify Topbar dropdown offers "Hollow candles" and switches cleanly to 'hollow'.
        const styleBtn = root.querySelector<HTMLButtonElement>('.vela-widget-style')!;
        styleBtn.click();
        await settle();
        const hollowOption = document.querySelector<HTMLElement>('[data-slot~="dropdown-menu-item"][data-value="hollow"]')!;
        expect(hollowOption).not.toBeNull();
        expect(hollowOption.textContent).toContain('Hollow candles');

        // Right-clicking 'hollow' straight inside the dropdown opens Hollow candles settings popup directly!
        hollowOption.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
        await settle();

        expect(ws.active.priceStyle).toBe('hollow');
        const dialog = document.querySelector<HTMLElement>('[data-slot~="dialog-content"][data-state="open"]')!;
        expect(dialog).not.toBeNull();
        expect(dialog.hidden).toBe(false);
        const hollowGroup = dialog.querySelector<HTMLElement>('[data-sd-id="symbol.style.hollow"]')!;
        expect(hollowGroup).not.toBeNull();
        expect(hollowGroup.classList.contains('vela-sd-hide')).toBe(false);
        expect(dialog.querySelector<HTMLElement>('[data-sd-id="symbol.style.candles"]')!.classList.contains('vela-sd-hide')).toBe(true);

        // 2. Customize hollow settings inside the popup -> writes to config.hollow without mutating config.candles.
        const prevCloseToggle = hollowGroup.querySelector<HTMLElement>(
            '[data-sd-id="symbol.style.hollow.prev-close"] [data-slot~="checkbox"], [data-sd-id="symbol.style.hollow.prev-close"] button, [data-sd-id="symbol.style.hollow.prev-close"] input',
        )!;
        expect(prevCloseToggle).not.toBeNull();
        prevCloseToggle.click();

        const cfg = ws.active.chart.renderer.getConfig() as {
            hollow: { colorByPrevClose: boolean; borderVisible: boolean; upColor: string };
            candles: { borderVisible: boolean };
        };
        expect(cfg.hollow.colorByPrevClose).toBe(false);
        expect(cfg.hollow.borderVisible).toBe(true);
        expect(cfg.candles.borderVisible).toBe(false);

        // Close dialog, then verify right-click context menu model + body context menu exposes "Hollow candles settings…".
        const items = bodyItems({ drawings: 0, indicators: 0, style: { label: 'Hollow candles', icon: 'style-hollow' } });
        expect(items.find((i) => i.id === 'settings:Symbol')?.label).toBe('Hollow candles settings…');

        // Close settings dialog via Close button and re-open via right-click on Topbar style button.
        dialog.querySelector<HTMLButtonElement>('[data-slot~="dialog-close"]')!.click();
        await settle();
        expect(document.querySelector('[data-slot~="dialog-content"][data-state="open"]')).toBeNull();

        styleBtn.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
        await settle();
        expect(document.querySelector('[data-slot~="dialog-content"][data-state="open"] [data-sd-id="symbol.style.hollow"]')).not.toBeNull();
    });
});
