// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it } from 'vitest';

(globalThis as { CSS?: unknown }).CSS ??= { escape: (v: string) => v };
(globalThis as { ResizeObserver?: unknown }).ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
};

import { VelaWorkspace } from '../src/workspace/VelaWorkspace';
import { registerWatchlistPanel, setWatchlistFavorite } from '../src/widget/watchlist';
import {
    getDockMagnifySettings,
    reloadDockMagnifySettings,
    resetDockMagnifySettings,
    setDockMagnifySettings,
} from '../src/ui/dockMagnify';
import type { DataProvider, SymbolDescriptor } from '../src/core/ports/DataProvider';

beforeAll(() => {
    Element.prototype.animate ??= (() => ({ cancel() {}, finish() {}, addEventListener() {} })) as unknown as Element['animate'];
});

const mem = new Map<string, string>();
Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
        getItem: (k: string) => mem.get(k) ?? null,
        setItem: (k: string, v: string) => {
            mem.set(k, v);
        },
        removeItem: (k: string) => {
            mem.delete(k);
        },
        clear: () => {
            mem.clear();
        },
    },
});

const COINS: SymbolDescriptor[] = [
    { ticker: 'BTCUSDT', description: 'Bitcoin / Tether', type: 'crypto', provider: 'mock', prefix: 'BINANCE' },
    { ticker: 'ETHUSDT', description: 'Ethereum / Tether', type: 'crypto', provider: 'mock', prefix: 'BINANCE' },
    { ticker: 'SOLUSDT', description: 'Solana / Tether', type: 'crypto', provider: 'mock', prefix: 'BINANCE' },
    { ticker: 'SUIUSDT', description: 'Sui / Tether', type: 'crypto', provider: 'mock', prefix: 'BINANCE' },
];

function mockProvider(): DataProvider {
    return {
        listSymbols: async () => COINS,
        getBars: async () => [{ time: 1_700_000_000_000, open: 100, high: 105, low: 98, close: 102, volume: 10 }],
    };
}

const disposers: Array<() => void> = [];
afterEach(() => {
    for (const off of disposers.splice(0)) off();
    mem.clear();
    resetDockMagnifySettings();
    document.body.replaceChildren();
});

const settled = (ms = 35): Promise<void> => new Promise((r) => setTimeout(r, ms));

function stubAxisRects(els: readonly HTMLElement[], axis: 'x' | 'y', step = 44, size = 36): number[] {
    const centers: number[] = [];
    els.forEach((el, i) => {
        const start = 20 + i * step;
        const rect =
            axis === 'x'
                ? { left: start, right: start + size, top: 8, bottom: 8 + size, width: size, height: size, x: start, y: 8 }
                : { left: 8, right: 8 + size, top: start, bottom: start + size, width: size, height: size, x: 8, y: start };
        el.getBoundingClientRect = () => ({ ...rect, toJSON: () => rect }) as DOMRect;
        centers.push(start + size / 2);
    });
    return centers;
}

function dispatchPointer(el: HTMLElement, type: 'pointermove' | 'pointerleave', coords: { x?: number; y?: number } = {}): void {
    const ev = new Event(type, { bubbles: true }) as Event & { clientX: number; clientY: number; pointerType: string };
    Object.defineProperties(ev, {
        clientX: { value: coords.x ?? 0 },
        clientY: { value: coords.y ?? 0 },
        pointerType: { value: 'mouse' },
    });
    el.dispatchEvent(ev);
}

function parseScale(el: HTMLElement): number {
    const m = /scale\(([\d.]+)\)/.exec(el.style.transform);
    return m ? Number(m[1]) : 1;
}

async function pumpFrames(count = 14): Promise<void> {
    for (let i = 0; i < count; i += 1) {
        await new Promise((r) => setTimeout(r, 18));
    }
}

describe('Dock magnification settings and multi-surface Gaussian hover effect', () => {
    it('clamps, persists, and reloads dock magnification settings', () => {
        expect(getDockMagnifySettings()).toEqual({
            enabled: true,
            magnification: 145,
            size: 125,
            smoothness: 84,
        });

        const updated = setDockMagnifySettings({
            magnification: 260,
            size: 35,
            smoothness: 150,
            enabled: false,
        });
        expect(updated).toEqual({
            enabled: false,
            magnification: 200,
            size: 50,
            smoothness: 100,
        });

        expect(reloadDockMagnifySettings()).toEqual(updated);
        expect(resetDockMagnifySettings()).toEqual({
            enabled: true,
            magnification: 145,
            size: 125,
            smoothness: 84,
        });
    });

    it('exposes Canvas Settings sliders for magnification, spread size, smoothness, and toggle', async () => {
        const host = document.createElement('div');
        document.body.append(host);
        const ws = new VelaWorkspace(host, {
            layout: '1',
            layoutMode: 'desktop',
            symbol: 'mock:BTCUSDT',
            volume: false,
            pineEditor: false,
            sidebar: true,
            providers: { mock: mockProvider },
        });
        disposers.push(() => ws.destroy());
        await ws.cells()[0]!.chart.ready();
        await settled();

        const root = host.querySelector<HTMLElement>('.vela-workspace')!;
        ws.cells()[0]!.chart.renderer.openSettings('Canvas');
        await settled();

        const dialog = root.querySelector<HTMLElement>('[data-slot="dialog"]') ?? root;
        const paneHost = dialog.querySelector<HTMLElement>('.vela-sd-pane')!;
        expect(paneHost).not.toBeNull();

        const text = paneHost.textContent ?? '';
        expect(text).toContain('Dock magnification');
        expect(text).toContain('Hover magnification');
        expect(text).toContain('Magnification');
        expect(text).toContain('Spread size');
        expect(text).toContain('Smoothness');

        const toggleRow = [...paneHost.querySelectorAll<HTMLElement>('.vela-sd-bool')].find((el) =>
            (el.textContent ?? '').includes('Hover magnification'),
        )!;
        const toggleCheckbox = toggleRow?.querySelector<HTMLInputElement>('input[type="checkbox"]') ?? null;
        expect(toggleCheckbox).not.toBeNull();

        const sliders = [...paneHost.querySelectorAll<HTMLElement>('[data-slot="slider-thumb"]')];
        expect(sliders.length).toBeGreaterThanOrEqual(3);
        const dockSliders = sliders.slice(-3);

        // Step Magnification up by +5% (145 -> 150), Spread size +5px (125 -> 130), Smoothness +2% (84 -> 86) via slider keys
        for (const thumb of dockSliders) {
            thumb.focus();
            thumb.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
        }
        await settled();

        expect(getDockMagnifySettings()).toEqual({
            enabled: true,
            magnification: 150,
            size: 130,
            smoothness: 86,
        });

        // Adjust with the + and - step buttons beside each slider
        const sliderWraps = [...paneHost.querySelectorAll<HTMLElement>('.vela-sd-slider-wrap')].slice(-3);
        expect(sliderWraps).toHaveLength(3);
        sliderWraps[0]!.querySelector<HTMLButtonElement>('[data-step-dir="inc"]')!.click();
        sliderWraps[1]!.querySelector<HTMLButtonElement>('[data-step-dir="dec"]')!.click();
        sliderWraps[2]!.querySelector<HTMLButtonElement>('[data-step-dir="inc"]')!.click();

        expect(getDockMagnifySettings()).toEqual({
            enabled: true,
            magnification: 155,
            size: 125,
            smoothness: 88,
        });
        expect(sliderWraps[0]!.querySelector('.vela-sd-slider-readout')?.textContent).toBe('155%');
        expect(sliderWraps[1]!.querySelector('.vela-sd-slider-readout')?.textContent).toBe('125px');
        expect(sliderWraps[2]!.querySelector('.vela-sd-slider-readout')?.textContent).toBe('88%');

        toggleCheckbox!.click();
        expect(getDockMagnifySettings().enabled).toBe(false);
    });

    it('applies Gaussian hover magnification across sidebar, topbar, drawing toolbar, watchlist, coins picker, and marquee', async () => {
        disposers.push(registerWatchlistPanel());
        setWatchlistFavorite('BTCUSDT', true);
        setWatchlistFavorite('ETHUSDT', true);
        setWatchlistFavorite('SOLUSDT', true);
        setWatchlistFavorite('SUIUSDT', true);

        const host = document.createElement('div');
        document.body.append(host);
        const ws = new VelaWorkspace(host, {
            layout: '1',
            layoutMode: 'desktop',
            symbol: 'mock:BTCUSDT',
            volume: false,
            pineEditor: false,
            sidebar: true,
            providers: { mock: mockProvider },
        });
        disposers.push(() => ws.destroy());
        await ws.cells()[0]!.chart.ready();
        await settled();

        const root = host.querySelector<HTMLElement>('.vela-workspace')!;
        setDockMagnifySettings({ enabled: true, magnification: 160, size: 120, smoothness: 45 });

        // 1. Right Sidebar icons
        const sidebar = root.querySelector<HTMLElement>('.vela-sidebar')!;
        const sidebarBtns = [...sidebar.querySelectorAll<HTMLElement>('.vela-sidebar-btn')];
        expect(sidebarBtns.length).toBeGreaterThanOrEqual(3);
        const sbCenters = stubAxisRects(sidebarBtns, 'y', 46, 40);
        const sbCenterIdx = 1;
        dispatchPointer(sidebar, 'pointermove', { x: 24, y: sbCenters[sbCenterIdx] });
        await pumpFrames();

        const sbScaleCenter = parseScale(sidebarBtns[sbCenterIdx]!.querySelector<HTMLElement>('.vela-icon')!);
        const sbScaleNear = parseScale(sidebarBtns[0]!.querySelector<HTMLElement>('.vela-icon')!);
        const sbScaleFar = sidebarBtns.length > 3 ? parseScale(sidebarBtns[3]!.querySelector<HTMLElement>('.vela-icon')!) : 1;
        expect(sbScaleCenter).toBeGreaterThan(1.3);
        expect(sbScaleCenter).toBeGreaterThan(sbScaleNear);
        expect(sbScaleNear).toBeGreaterThan(sbScaleFar);

        // Increase spread size -> neighbor scales noticeably higher
        setDockMagnifySettings({ size: 210 });
        dispatchPointer(sidebar, 'pointermove', { x: 24, y: sbCenters[sbCenterIdx] });
        await pumpFrames();
        const sbScaleNearWide = parseScale(sidebarBtns[0]!.querySelector<HTMLElement>('.vela-icon')!);
        expect(sbScaleNearWide).toBeGreaterThan(sbScaleNear);

        // Disabling resets all transforms immediately
        setDockMagnifySettings({ enabled: false });
        expect(sidebarBtns[sbCenterIdx]!.querySelector<HTMLElement>('.vela-icon')!.style.transform).toBe('');
        expect(sidebarBtns[sbCenterIdx]!.querySelector<HTMLElement>('.vela-icon')!.dataset.dockMag).toBeUndefined();
        setDockMagnifySettings({ enabled: true, size: 120 });

        // 2. Topbar tools & cluster buttons
        const topbar = root.querySelector<HTMLElement>('.vela-widget-topbar')!;
        const topTools = [...topbar.querySelectorAll<HTMLElement>('.vela-widget-tool')].filter(
            (el) => !el.hidden && !el.closest('[hidden]') && !el.closest('[data-topbar-hidden]'),
        );
        expect(topTools.length).toBeGreaterThanOrEqual(2);
        const tbCenters = stubAxisRects(topTools, 'x', 44, 34);
        dispatchPointer(topbar, 'pointermove', { x: tbCenters[0], y: 18 });
        await pumpFrames();
        const tbIcon0 = topTools[0]!.querySelector<HTMLElement>('.vela-icon') ?? topTools[0]!;
        expect(parseScale(tbIcon0)).toBeGreaterThan(1.1);
        dispatchPointer(topbar, 'pointerleave');
        await pumpFrames();
        expect(tbIcon0.style.transform).toBe('');

        // 3. Left Drawing Toolbar icons (mounted inside VelaWorkspace)
        const dtbRoot = root.querySelector<HTMLElement>('.vela-dtb')!;
        expect(dtbRoot).not.toBeNull();
        const dtbItems = [...dtbRoot.querySelectorAll<HTMLElement>('.vela-dtb-btn, .vela-dtb-cell')].filter(
            (el) => !el.hidden && el.style.display !== 'none',
        );
        expect(dtbItems.length).toBeGreaterThanOrEqual(3);
        const dtbCenters = stubAxisRects(dtbItems, 'y', 44, 38);
        dispatchPointer(dtbRoot, 'pointermove', { x: 20, y: dtbCenters[1] });
        await pumpFrames();
        const dtbIconCenter = dtbItems[1]!.querySelector<HTMLElement & ElementCSSInlineStyle>('.vela-dtb-hit svg') ?? dtbItems[1]!.querySelector<HTMLElement>('.vela-dtb-hit')!;
        const dtbIconNear = dtbItems[0]!.querySelector<HTMLElement & ElementCSSInlineStyle>('.vela-dtb-hit svg') ?? dtbItems[0]!.querySelector<HTMLElement>('.vela-dtb-hit')!;
        expect(parseScale(dtbIconCenter)).toBeGreaterThan(1.2);
        expect(parseScale(dtbIconCenter)).toBeGreaterThan(parseScale(dtbIconNear));

        // 4. Right Watchlist Panel coin rows
        const wlBtn = sidebarBtns.find((b) => b.dataset.id === 'watchlist')!;
        expect(wlBtn).not.toBeUndefined();
        wlBtn.click();
        await settled();
        const wlList = root.querySelector<HTMLElement>('.vela-wl-list')!;
        const wlRows = [...wlList.querySelectorAll<HTMLElement>('.vela-wl-row')];
        expect(wlRows.length).toBeGreaterThanOrEqual(3);
        const wlCenters = stubAxisRects(wlRows, 'y', 38, 34);
        dispatchPointer(wlList, 'pointermove', { x: 60, y: wlCenters[1] });
        await pumpFrames();
        const wlSymCenter = wlRows[1]!.querySelector<HTMLElement>('.vela-wl-symcell')!;
        expect(parseScale(wlSymCenter)).toBeGreaterThan(1.08);
        expect(wlSymCenter.style.transformOrigin).toBe('left center');

        // 5. Coins Picker Dialog rows, Browse/Exchanges rail, and topbar tabs/controls
        root.querySelector<HTMLButtonElement>('.vela-widget-symbol')!.click();
        await settled();
        const spList = root.querySelector<HTMLElement>('.vela-sp-list')!;
        const spRows = [...spList.querySelectorAll<HTMLElement>('.vela-sp-row')];
        expect(spRows.length).toBeGreaterThanOrEqual(3);
        const spCenters = stubAxisRects(spRows, 'y', 46, 42);
        dispatchPointer(spList, 'pointermove', { x: 90, y: spCenters[1] });
        await pumpFrames();
        const spCoinCenter = spRows[1]!.querySelector<HTMLElement>('.vela-sp-coin')!;
        expect(parseScale(spCoinCenter)).toBeGreaterThan(1.15);
        expect(spCoinCenter.style.transformOrigin).toBe('left center');

        // Browse & Exchanges rail inside Coins Picker
        const spRail = root.querySelector<HTMLElement>('.vela-sp-rail')!;
        const spRailBtns = [...spRail.querySelectorAll<HTMLElement>('.vela-sp-rail-btn')];
        expect(spRailBtns.length).toBeGreaterThanOrEqual(4);
        const spRailCenters = stubAxisRects(spRailBtns, 'y', 32, 30);
        dispatchPointer(spRail, 'pointermove', { x: 40, y: spRailCenters[1] });
        await pumpFrames();
        const spRailLblCenter = spRailBtns[1]!.querySelector<HTMLElement>('.vela-sp-rail-btn-label')!;
        const spRailLblFar = spRailBtns[spRailBtns.length - 1]!.querySelector<HTMLElement>('.vela-sp-rail-btn-label')!;
        expect(parseScale(spRailLblCenter)).toBeGreaterThan(1.15);
        expect(parseScale(spRailLblCenter)).toBeGreaterThan(parseScale(spRailLblFar));

        // Top tabs & search bar controls inside Coins Picker
        const spTabsWrap = root.querySelector<HTMLElement>('.vela-sp-tabs-wrap')!;
        const spTabs = [...spTabsWrap.querySelectorAll<HTMLElement>("[data-slot='tabs-trigger']")];
        expect(spTabs.length).toBeGreaterThanOrEqual(4);
        const spTabCenters = stubAxisRects(spTabs, 'x', 66, 56);
        dispatchPointer(spTabsWrap, 'pointermove', { x: spTabCenters[1], y: 14 });
        await pumpFrames();
        expect(parseScale(spTabs[1]!)).toBeGreaterThan(1.15);
        expect(parseScale(spTabs[1]!)).toBeGreaterThan(parseScale(spTabs[spTabs.length - 1]!));

        const spSearchRow = root.querySelector<HTMLElement>('.vela-sp-searchrow')!;
        const spHeadControls = [...spSearchRow.querySelectorAll<HTMLElement>('.vela-sp-search-icon, .vela-sp-chip, .vela-sp-close')].filter(
            (el) => !el.hidden,
        );
        const spHeadCenters = stubAxisRects(spHeadControls, 'x', 80, 28);
        dispatchPointer(spSearchRow, 'pointermove', { x: spHeadCenters[spHeadControls.length - 1], y: 14 });
        await pumpFrames();
        expect(parseScale(spHeadControls[spHeadControls.length - 1]!)).toBeGreaterThan(1.2);

        root.querySelector<HTMLButtonElement>('.vela-sp-close')!.click();
        await settled();

        // 6. Indicators Picker rows, top tabs, and search bar controls
        root.querySelector<HTMLButtonElement>('.vela-widget-indicators')!.click();
        await settled();
        const ipList = root.querySelector<HTMLElement>('.vela-ip-list')!;
        const ipRows = [...ipList.querySelectorAll<HTMLElement>('.vela-ip-row')];
        expect(ipRows.length).toBeGreaterThanOrEqual(3);
        const ipCenters = stubAxisRects(ipRows, 'y', 54, 48);
        dispatchPointer(ipList, 'pointermove', { x: 80, y: ipCenters[1] });
        await pumpFrames();
        const ipHeadCenter = ipRows[1]!.querySelector<HTMLElement>('.vela-ip-headgroup')!;
        expect(parseScale(ipHeadCenter)).toBeGreaterThan(1.15);
        expect(ipHeadCenter.style.transformOrigin).toBe('left center');

        const ipTabsBar = root.querySelector<HTMLElement>('.vela-ip-tabsbar')!;
        const ipTabs = [...ipTabsBar.querySelectorAll<HTMLElement>("[data-slot='tabs-trigger']")];
        expect(ipTabs.length).toBeGreaterThanOrEqual(4);
        const ipTabCenters = stubAxisRects(ipTabs, 'x', 72, 62);
        dispatchPointer(ipTabsBar, 'pointermove', { x: ipTabCenters[1], y: 14 });
        await pumpFrames();
        expect(parseScale(ipTabs[1]!)).toBeGreaterThan(1.15);
        expect(parseScale(ipTabs[1]!)).toBeGreaterThan(parseScale(ipTabs[ipTabs.length - 1]!));

        const ipSearchRow = root.querySelector<HTMLElement>('.vela-ip-searchrow')!;
        const ipCloseBtn = ipSearchRow.querySelector<HTMLButtonElement>('.vela-ip-closebtn')!;
        const ipHeadCtrls = [...ipSearchRow.querySelectorAll<HTMLElement>('.vela-ip-searchicon, .vela-ip-slotpill, .vela-ip-closebtn')];
        const ipHeadCenters = stubAxisRects(ipHeadCtrls, 'x', 80, 28);
        dispatchPointer(ipSearchRow, 'pointermove', { x: ipHeadCenters[ipHeadCtrls.length - 1], y: 14 });
        await pumpFrames();
        expect(parseScale(ipCloseBtn)).toBeGreaterThan(1.2);
        ipCloseBtn.click();
        await settled();

        // 7. Marquee price slider chips
        const marquee = root.querySelector<HTMLElement>('.vela-wt-marquee')!;
        const marqueeChips = [...marquee.querySelectorAll<HTMLElement>('.vela-wt-marquee-group:not([aria-hidden]) .vela-wt-marquee-chip')];
        expect(marqueeChips.length).toBe(4);
        const mqCenters = stubAxisRects(marqueeChips, 'x', 96, 86);
        dispatchPointer(marquee, 'pointermove', { x: mqCenters[1], y: 15 });
        await pumpFrames();
        expect(parseScale(marqueeChips[1]!)).toBeGreaterThan(1.2);
        expect(parseScale(marqueeChips[1]!)).toBeGreaterThan(parseScale(marqueeChips[0]!));

        // 7. Smooth GPU genie close animation for popups and soft fade for right side panels
        const sheetText = [...document.querySelectorAll('style')].map((s) => s.textContent ?? '').join('\n');
        expect(sheetText).toContain('vela-dialog-out');
        expect(sheetText).toContain('perspective(900px)');
        expect(sheetText).toContain('vela-panel-out');
        expect(sheetText).toContain('translate3d(8px, 0, 0)');
    });
});
