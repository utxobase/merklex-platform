// @vitest-environment jsdom
// Browser-style workspace tabs: click `+` to open a new layout tab with the same or
// a different ticker, switch between tabs preserving independent layouts/tickers,
// rename tabs inline, close tabs, and round-trip tab state across persistence.
import { afterEach, beforeAll, describe, expect, it } from 'vitest';

(globalThis as { CSS?: unknown }).CSS ??= { escape: (v: string) => v };
if (typeof HTMLElement !== 'undefined') HTMLElement.prototype.scrollIntoView ??= () => {};
(globalThis as { ResizeObserver?: unknown }).ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
};

import { VelaWorkspace } from '../src/workspace/VelaWorkspace';

beforeAll(() => {
    Element.prototype.animate ??= (() => ({ cancel() {}, finish() {}, addEventListener() {} })) as unknown as Element['animate'];
});

const live: VelaWorkspace[] = [];
afterEach(() => {
    for (const ws of live.splice(0)) ws.destroy();
    document.body.innerHTML = '';
    document.head.innerHTML = '';
});

function mountWorkspace(opts: Record<string, unknown> = {}): { host: HTMLElement; ws: VelaWorkspace } {
    const host = document.createElement('div');
    document.body.append(host);
    const ws = new VelaWorkspace(host, {
        layout: '4',
        symbol: 'BTCUSDT',
        layoutMode: 'desktop',
        sidebar: true,
        ...opts,
    } as never);
    live.push(ws);
    return { host, ws };
}

describe('browser-style workspace tabs', () => {
    it('opens a new layout tab on + with options for same ticker, different ticker, and grid layout', async () => {
        const { host, ws } = mountWorkspace();
        expect(ws.cells()).toHaveLength(4);

        const tabbar = host.querySelector<HTMLElement>('.vela-ws-tabs')!;
        expect(tabbar).not.toBeNull();
        expect(tabbar.querySelectorAll('.vela-wt-tab')).toHaveLength(1);
        expect(tabbar.querySelector('.vela-wt-title')!.textContent).toBe('BTCUSDT');
        expect(tabbar.querySelector('.vela-wt-badge')!.textContent).toBe('2×2');

        // Click `+` opens a new tab and displays the quick setup popover
        tabbar.querySelector<HTMLButtonElement>('.vela-wt-add')!.click();
        const tabs = [...tabbar.querySelectorAll<HTMLElement>('.vela-wt-tab')];
        expect(tabs).toHaveLength(2);
        expect(tabs[0]!.dataset.active).toBe('0');
        expect(tabs[1]!.dataset.active).toBe('1');
        expect(ws.cells()).toHaveLength(1);

        const setup = host.querySelector<HTMLElement>('.vela-wt-popover');
        expect(setup).not.toBeNull();
        expect(setup!.querySelector('.vela-wt-same-btn')!.textContent).toContain('BTCUSDT');

        // Switch new tab layout to 1x2 right from setup popover
        setup!.querySelector<HTMLButtonElement>('.vela-wt-layout-btn[data-layout-grid="1x2"]')!.click();
        expect(ws.cells()).toHaveLength(2);
        const updatedTab2 = tabbar.querySelectorAll<HTMLElement>('.vela-wt-tab')[1]!;
        expect(updatedTab2.querySelector('.vela-wt-badge')!.textContent).toBe('1×2');

        // Choose a different ticker button opens SymbolPicker directly onto the new tab
        setup!.querySelector<HTMLButtonElement>('.vela-wt-diff-btn')!.click();
        await new Promise((r) => setTimeout(r, 15));
        expect(host.querySelector('.vela-wt-popover')).toBeNull();
        expect(document.querySelector('[data-slot~="dialog-content"]')).not.toBeNull();
        expect(host.querySelector('.vela-sp-chip')?.textContent).toContain('BTCUSDT');
    });

    it('updates the new tab title immediately when choosing a different ticker from SymbolPicker', async () => {
        const { host, ws } = mountWorkspace({
            layout: '4',
            symbol: 'mock:BTCUSDT',
            providers: {
                mock: () => ({
                    listSymbols: async () => [
                        { ticker: 'BTCUSDT', description: 'Bitcoin / Tether', type: 'crypto', provider: 'mock', prefix: 'BINANCE' },
                        { ticker: 'NVDA', description: 'NVIDIA Corp.', type: 'stock', provider: 'mock', prefix: 'NASDAQ' },
                    ],
                    getBars: async () => [],
                }),
            },
        });
        await ws.chart.ready();

        const tabbar = host.querySelector<HTMLElement>('.vela-ws-tabs')!;
        tabbar.querySelector<HTMLButtonElement>('.vela-wt-add')!.click();
        host.querySelector<HTMLButtonElement>('.vela-wt-diff-btn')!.click();
        await new Promise((r) => setTimeout(r, 15));

        expect(host.querySelector('.vela-sp-rail')).not.toBeNull();
        expect(host.querySelector('.vela-sp-detail')).not.toBeNull();
        expect(host.querySelector('.vela-sp-spark')).not.toBeNull();

        const nvdaRow = host.querySelector<HTMLElement>('.vela-sp-row[data-ticker="NVDA"]')!;
        expect(nvdaRow).not.toBeNull();
        nvdaRow.click();

        const tabEls = [...tabbar.querySelectorAll<HTMLElement>('.vela-wt-tab')];
        expect(tabEls[1]!.querySelector('.vela-wt-title')!.textContent).toBe('NVDA');
        expect(ws.active.symbol).toContain('NVDA');
    });

    it('switches tabs preserving independent layouts and tickers, renames inline, closes tabs, and persists', () => {
        const { host, ws } = mountWorkspace({ layout: '2v', symbol: 'BTCUSDT' });
        expect(ws.cells()).toHaveLength(2);

        const tabbar = host.querySelector<HTMLElement>('.vela-ws-tabs')!;
        tabbar.querySelector<HTMLButtonElement>('.vela-wt-add')!.click();
        // Close setup popover and pick a different ticker on Tab 2
        host.querySelector<HTMLButtonElement>('.vela-wt-same-btn')!.click();
        ws.active.setSymbol('SOLUSDT');
        expect(ws.cells()).toHaveLength(1);

        const tabEls = (): HTMLElement[] => [...tabbar.querySelectorAll<HTMLElement>('.vela-wt-tab')];
        expect(tabEls()[1]!.querySelector('.vela-wt-title')!.textContent).toBe('SOLUSDT');

        // Double-click Tab 2 label to rename inline
        tabEls()[1]!.querySelector('.vela-wt-title')!.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
        const renameInput = tabbar.querySelector<HTMLInputElement>('.vela-wt-rename')!;
        renameInput.value = 'Altcoins';
        renameInput.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
        expect(tabEls()[1]!.querySelector('.vela-wt-title')!.textContent).toBe('Altcoins');

        // Switch back to Tab 1 -> restores 2v layout and BTCUSDT
        tabEls()[0]!.click();
        expect(ws.cells()).toHaveLength(2);
        expect(ws.active.symbol).toContain('BTCUSDT');
        expect(tabEls()[0]!.dataset.active).toBe('1');

        // Switch back to Tab 2 -> restores 1-cell SOLUSDT layout
        tabEls()[1]!.click();
        expect(ws.cells()).toHaveLength(1);
        expect(ws.active.symbol).toContain('SOLUSDT');

        // Persist and restore tabs into a fresh workspace
        const saved = ws.getState();
        const host2 = document.createElement('div');
        document.body.append(host2);
        const ws2 = new VelaWorkspace(host2, { layout: '4', layoutMode: 'desktop', sidebar: true });
        live.push(ws2);
        ws2.applyState(saved);
        const restoredTabs = [...host2.querySelectorAll<HTMLElement>('.vela-wt-tab')];
        expect(restoredTabs).toHaveLength(2);
        expect(restoredTabs[1]!.dataset.active).toBe('1');
        expect(restoredTabs[1]!.querySelector('.vela-wt-title')!.textContent).toBe('Altcoins');

        // Close Tab 2 returns to Tab 1 and hides close button on lone remaining tab
        restoredTabs[1]!.querySelector<HTMLButtonElement>('.vela-wt-close')!.click();
        const remaining = [...host2.querySelectorAll<HTMLElement>('.vela-wt-tab')];
        expect(remaining).toHaveLength(1);
        expect(remaining[0]!.querySelector('.vela-wt-close')).toBeNull();
        expect(ws2.cells()).toHaveLength(2);
    });

    it('can be opted out via tabs: false', () => {
        const { host } = mountWorkspace({ tabs: false });
        expect(host.querySelector('.vela-ws-tabs')).toBeNull();
    });

    it('exposes mixed horizontal+vertical layouts (3, 4, 5, 7 charts) in the topbar LayoutPicker with SVG glyphs', () => {
        const { host, ws } = mountWorkspace();
        const layoutBtn = host.querySelector<HTMLButtonElement>('.vela-widget-style[aria-label*="Layout"]')!;
        layoutBtn.click();

        const presets = [...host.querySelectorAll<HTMLButtonElement>('.vela-lp-preset')];
        expect(presets.map((b) => b.dataset.presetId)).toEqual(['3l', '3r', '3t', '3b', '4l', '4t', '5t', '5l', '7l']);
        expect(presets[0]!.querySelector('.vela-lp-preset-glyph svg')).not.toBeNull();

        presets.find((b) => b.dataset.presetId === '4l')!.click();
        expect(ws.layout.id).toBe('4l');
        expect(ws.cells()).toHaveLength(4);

        layoutBtn.click();
        host.querySelector<HTMLButtonElement>('.vela-lp-preset[data-preset-id="4t"]')!.click();
        expect(ws.layout.id).toBe('4t');
        expect(ws.cells()).toHaveLength(4);

        layoutBtn.click();
        host.querySelector<HTMLButtonElement>('.vela-lp-preset[data-preset-id="5t"]')!.click();
        expect(ws.layout.id).toBe('5t');
        expect(ws.cells()).toHaveLength(5);

        layoutBtn.click();
        const preset7 = host.querySelector<HTMLButtonElement>('.vela-lp-preset[data-preset-id="7l"]')!;
        preset7.click();
        expect(ws.layout.id).toBe('7l');
        expect(ws.cells()).toHaveLength(7);
    });
});
