// @vitest-environment jsdom
import { describe, it, expect, beforeAll, afterEach, vi } from 'vitest';

(globalThis as { CSS?: unknown }).CSS ??= { escape: (v: string) => v };
(globalThis as { ResizeObserver?: unknown }).ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
};

import { BLACK_THEME, DARK_THEME, DEFAULT_THEME_CONTRAST, applyThemeContrast, clampThemeContrast } from '../src/core/theme';
import { SettingsDialog } from '../src/renderers/native/chrome/SettingsDialog';
import { NativeRenderer } from '../src/renderers/native/NativeRenderer';
import { ChromeRenderer } from '../src/renderers/native/chrome/ChromeRenderer';
import { CrosshairRenderer } from '../src/renderers/native/chrome/CrosshairRenderer';
import { CoordinateSystem } from '../src/renderers/native/core/CoordinateSystem';
import { SceneGraph } from '../src/renderers/native/core/SceneGraph';
import { SymbolPicker } from '../src/widget/symbol-picker';
import { VelaWorkspace } from '../src/workspace/VelaWorkspace';
import { parseRgb } from '../src/core/color';

beforeAll(() => {
    Element.prototype.animate ??= (() => ({ cancel() {}, finish() {}, addEventListener() {} })) as unknown as Element['animate'];
});

const disposers: Array<() => void> = [];
afterEach(() => {
    for (const off of disposers.splice(0)) off();
    document.body.replaceChildren();
});

function luminance(color: string): number {
    const rgb = parseRgb(color);
    return rgb ? rgb.r * 0.2126 + rgb.g * 0.7152 + rgb.b * 0.0722 : 0;
}

describe('Black and chart theme contrast', () => {
    it('clamps invalid values to 0..100 and leaves contrast 50 unchanged', () => {
        expect(clampThemeContrast(undefined)).toBe(DEFAULT_THEME_CONTRAST);
        expect(clampThemeContrast(-20)).toBe(0);
        expect(clampThemeContrast(180)).toBe(100);
        expect(clampThemeContrast(64.6)).toBe(65);
        expect(applyThemeContrast(BLACK_THEME, 50)).toBe(BLACK_THEME);
    });

    it('scales grid, border, text, and UI tokens across 0..100 for BLACK_THEME', () => {
        const low = applyThemeContrast(BLACK_THEME, 10);
        const mid = applyThemeContrast(BLACK_THEME, 50);
        const high = applyThemeContrast(BLACK_THEME, 95);

        expect(luminance(high.textColor)).toBeGreaterThan(luminance(mid.textColor));
        expect(luminance(high.borderColor)).toBeGreaterThan(luminance(mid.borderColor));
        expect(luminance(high.gridColor)).toBeGreaterThan(luminance(mid.gridColor));
        expect(luminance(low.borderColor)).toBeLessThan(luminance(mid.borderColor));
        expect(luminance(low.gridColor)).toBeLessThan(luminance(mid.gridColor));
        expect(high.ui?.tokens?.['fg-bright']).toBe('#ffffff');
        expect(high.ui?.tokens?.['border-strong']).toBeTruthy();
        expect(low.ui?.tokens?.fg).toBeTruthy();
    });

    it('renders the Theme contrast slider in SettingsDialog and preserves theme id when syncing workspace contrast', () => {
        const host = document.createElement('div');
        document.body.append(host);
        const onContrast = vi.fn();
        const dlg = new SettingsDialog(host, BLACK_THEME);
        dlg.setThemeControl('black', () => {}, { value: 65, onChange: onContrast });
        dlg.open(new NativeRenderer().getConfig(), () => {}, () => {}, undefined, 'Canvas');
        disposers.push(() => dlg.destroy());

        const contrastRow = host.querySelector<HTMLElement>('[data-sd-id="canvas.theme.contrast"]');
        expect(contrastRow).not.toBeNull();
        expect(contrastRow!.textContent).toContain('65%');
        expect(contrastRow!.querySelector('[data-slot="slider"]')).not.toBeNull();

        const wsHost = document.createElement('div');
        document.body.append(wsHost);
        const ws = new VelaWorkspace(wsHost, { layout: '2h', layoutMode: 'desktop', theme: 'black' });
        disposers.push(() => ws.destroy());

        ws.setThemeContrast(85);
        expect(ws.active.chart.themeId).toBe('black');
        expect(ws.active.chart.themeContrast).toBe(85);
        expect(ws.getState().ext?.['vela.theme']).toBe('black');
        expect(ws.getState().ext?.['vela.themeContrast']).toBe(85);
        const wsRoot = wsHost.querySelector<HTMLElement>('.vela-workspace')!;
        const themeSheet = document.head.querySelector(`#vela-theme-${wsRoot.dataset.velaTheme}`)?.textContent ?? '';
        const borderMatch = themeSheet.match(/--vela-border-strong:\s*([^;]+);/);
        const fgMatch = themeSheet.match(/--vela-fg:\s*([^;]+);/);
        expect(borderMatch).not.toBeNull();
        expect(fgMatch).not.toBeNull();
        expect(luminance(borderMatch![1]!)).toBeGreaterThan(luminance(BLACK_THEME.borderColor));
        expect(luminance(fgMatch![1]!)).toBeGreaterThan(luminance(BLACK_THEME.textColor));

        const snap = ws.getState();
        ws.setThemeContrast(50);
        ws.applyState(snap);
        expect(ws.active.chart.themeContrast).toBe(85);
    });
});

describe('Rounded layout geometry and panel chrome', () => {
    it('styles workspace grid cells, active outlines, and splitters with smooth rounded corners', () => {
        const host = document.createElement('div');
        document.body.append(host);
        const ws = new VelaWorkspace(host, { layout: '2v', layoutMode: 'desktop', theme: 'dark' });
        disposers.push(() => ws.destroy());

        const styleEl = document.head.querySelector('#vela-workspace');
        const cssText = styleEl?.textContent ?? '';
        expect(cssText).toMatch(/\.vela-ws-grid\s*\{[^}]*border-radius:/);
        expect(cssText).toMatch(/\.vela-cell\s*\{[^}]*border-radius:[^}]*overflow:\s*hidden/);
        expect(cssText).toMatch(/\.vela-cell\[data-active='1'\]::after\s*\{[^}]*border-radius:/);
        expect(cssText).toMatch(/\.vela-ws-splitter\s*\{[^}]*border-radius:\s*999px/);
    });
});

describe('Smooth pane separator transitions', () => {
    it('paints gradient fade transitions between stacked panes and on separator hover', () => {
        const gradCalls: Array<[number, number, number, number]> = [];
        const fillRects: Array<[number, number, number, number]> = [];
        const addColorStop = vi.fn();
        const fakeCtx = {
            save: vi.fn(),
            restore: vi.fn(),
            setTransform: vi.fn(),
            scale: vi.fn(),
            clearRect: vi.fn(),
            direction: 'ltr',
            fillRect: (x: number, y: number, w: number, h: number) => fillRects.push([x, y, w, h]),
            createLinearGradient: (x0: number, y0: number, x1: number, y1: number) => {
                gradCalls.push([x0, y0, x1, y1]);
                return { addColorStop };
            },
            beginPath: vi.fn(),
            moveTo: vi.fn(),
            lineTo: vi.fn(),
            stroke: vi.fn(),
            setLineDash: vi.fn(),
            measureText: () => ({ width: 20 }),
            fillText: vi.fn(),
            font: '',
            textBaseline: 'middle',
            fillStyle: '',
            strokeStyle: '',
            lineWidth: 1,
            globalAlpha: 1,
        } as unknown as CanvasRenderingContext2D;

        const fakeCanvas = { width: 800, height: 400, getContext: () => fakeCtx } as unknown as HTMLCanvasElement;
        const chrome = new ChromeRenderer();
        chrome.mount(fakeCanvas);

        const coords = new CoordinateSystem();
        coords.setSize(730, 378, 1);
        coords.setBars([1000, 2000, 3000]);

        const scene = new SceneGraph();
        scene.ensurePane('price', 'price', 0, 3).bounds = { top: 0, height: 240 };
        scene.ensurePane('rsi', 'study', 1, 1).bounds = { top: 240, height: 138 };

        chrome.render(scene, coords, DARK_THEME);
        // Expect a vertical feather gradient around y=240 and a horizontal tapered hairline gradient at y=240
        expect(gradCalls.some(([, y0, , y1]) => y0 === 231 && y1 === 249)).toBe(true);
        expect(gradCalls.some(([x0, y0, x1, y1]) => x0 === 0 && y0 === 240 && x1 === 800 && y1 === 240)).toBe(true);
        expect(fillRects.some(([, y, w, h]) => y === 231 && w === 800 && h === 18)).toBe(true);

        const cross = new CrosshairRenderer();
        cross.mount(fakeCanvas);
        gradCalls.length = 0;
        cross.render(scene, coords, DARK_THEME, 240);
        expect(gradCalls.some(([, y0, , y1]) => y0 === 230 && y1 === 250)).toBe(true);
    });
});

describe('SymbolPicker separated futuristic layout', () => {
    it('separates the floating search bar pod from the ticker body card', () => {
        const host = document.createElement('div');
        document.body.append(host);
        const picker = new SymbolPicker({ host, onSelect: () => {} });
        picker.setSource(() => [
            { ticker: 'BTCUSDT', provider: 'binance', type: 'crypto', description: 'Bitcoin / Tether' },
            { ticker: 'ETHUSDT', provider: 'binance', type: 'crypto', description: 'Ethereum / Tether' },
        ]);
        picker.open('');
        disposers.push(() => picker.destroy());

        const dialogBody = host.querySelector('.vela-sp-dialog [data-slot="dialog-body"]');
        const head = host.querySelector('.vela-sp-head');
        const bodyCard = host.querySelector('.vela-sp-body-card');
        expect(dialogBody).not.toBeNull();
        expect(head).not.toBeNull();
        expect(bodyCard).not.toBeNull();
        expect(head!.parentElement).toBe(dialogBody);
        expect(bodyCard!.parentElement).toBe(dialogBody);
        expect(head!.contains(bodyCard!)).toBe(false);
        expect(bodyCard!.querySelector('.vela-sp-workspace')).not.toBeNull();
        expect(bodyCard!.querySelector('.vela-sp-list')).not.toBeNull();
        expect(bodyCard!.querySelector('.vela-sp-footer')).not.toBeNull();
    });
});
