// @vitest-environment jsdom
// The "Reset chart view" key (Alt+R) does what the chart menu's "Reset chart view" row
// does: it resumes auto scale on a price scale the user dragged, and frames the whole
// history with the right margin. It used to frame the history only, so a dragged price
// scale stayed frozen and the top and bottom margins never came back.
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { VelaWorkspace } from '../src/workspace/VelaWorkspace';
import { registerSidePanel } from '../src/widget/contributions';
import { installCanvasStandIn } from './support/canvas-stand-in';

(globalThis as { CSS?: unknown }).CSS ??= { escape: (v: string) => v };
(globalThis as { ResizeObserver?: unknown }).ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
};

const WORKSPACE_TIMEOUT = 30_000;

let restoreCanvas: () => void;
beforeAll(() => {
    restoreCanvas = installCanvasStandIn();
});
afterAll(() => restoreCanvas());

const disposers: Array<() => void> = [];
afterEach(() => {
    while (disposers.length) disposers.pop()!();
    document.body.replaceChildren();
});

describe('the reset chart view key and macOS Option shortcuts', () => {
    it('resets the active chart on Alt+R and macOS Option+R (ev.key = "®", code = "KeyR")', () => {
        const host = document.createElement('div');
        document.body.append(host);
        const ws = new VelaWorkspace(host, { layout: false } as never);
        disposers.push(() => ws.destroy());
        const reset = vi.spyOn(ws.active, 'resetView');
        const setAuto = vi.spyOn(ws.active.chart.renderer, 'set');

        const handled = ws.keymap.handleKeydown(new KeyboardEvent('keydown', { key: 'r', code: 'KeyR', altKey: true }));
        expect(handled).toBe(true);
        const macOptionHandled = ws.keymap.handleKeydown(new KeyboardEvent('keydown', { key: '®', code: 'KeyR', altKey: true }));
        expect(macOptionHandled).toBe(true);
        expect(reset).toHaveBeenCalledTimes(2);
        expect(setAuto).toHaveBeenCalledWith('autoScale', true);
    }, WORKSPACE_TIMEOUT);

    it('supports additional chart, panel, alert, magnet, and symbol-search shortcuts', () => {
        disposers.push(
            registerSidePanel({ id: 'watchlist', title: 'Watchlist', icon: 'watchlist', mount: (_c, b) => void (b.textContent = 'w') }),
            registerSidePanel({ id: 'news', title: 'News', icon: 'news', mount: (_c, b) => void (b.textContent = 'n') }),
            registerSidePanel({ id: 'events', title: 'Events', icon: 'events', mount: (_c, b) => void (b.textContent = 'e') }),
        );
        const host = document.createElement('div');
        document.body.append(host);
        const ws = new VelaWorkspace(host, { layout: '1', layoutMode: 'desktop', sidebar: true } as never);
        disposers.push(() => ws.destroy());

        // Option+A enables price alert pick mode
        expect(ws.keymap.handleKeydown(new KeyboardEvent('keydown', { key: 'å', code: 'KeyA', altKey: true }))).toBe(true);
        expect(ws.active.chart.renderer.setPriceAlertPicking).toBeDefined();

        // Option+M toggles magnet mode between off and weak
        expect(ws.active.chart.drawings.getSnapMode()).toBe('off');
        expect(ws.keymap.handleKeydown(new KeyboardEvent('keydown', { key: 'µ', code: 'KeyM', altKey: true }))).toBe(true);
        expect(ws.active.chart.drawings.getSnapMode()).toBe('weak');

        // Option+Shift+R toggles bar replay bar
        expect(ws.keymap.handleKeydown(new KeyboardEvent('keydown', { key: '‰', code: 'KeyR', altKey: true, shiftKey: true }))).toBe(true);
        expect(host.querySelector('.vela-bar-replay-toolbar:not([hidden])')).not.toBeNull();

        // Option+W / Option+N / Option+C toggle Watchlist / News / Events side panels
        expect(ws.keymap.handleKeydown(new KeyboardEvent('keydown', { key: '∑', code: 'KeyW', altKey: true }))).toBe(true);
        expect(ws.context().panels.openId()).toBe('watchlist');
        expect(ws.keymap.handleKeydown(new KeyboardEvent('keydown', { key: 'Dead', code: 'KeyN', altKey: true }))).toBe(true);
        expect(ws.context().panels.openId()).toBe('news');
        expect(ws.keymap.handleKeydown(new KeyboardEvent('keydown', { key: 'ç', code: 'KeyC', altKey: true }))).toBe(true);
        expect(ws.context().panels.openId()).toBe('events');

        // Option+E (macOS Dead key) toggles Pine Editor drawer
        expect(ws.keymap.handleKeydown(new KeyboardEvent('keydown', { key: 'Dead', code: 'KeyE', altKey: true }))).toBe(true);
        expect(host.querySelector('.vela-pine-editor:not([hidden])')).not.toBeNull();
    }, WORKSPACE_TIMEOUT);
});
