// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it } from 'vitest';

(globalThis as { CSS?: unknown }).CSS ??= { escape: (v: string) => v };
(globalThis as { ResizeObserver?: unknown }).ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
};

import { VelaWorkspace } from '../src/workspace/VelaWorkspace';
import { registerWatchlistPanel, listWatchlistFavoriteTickers } from '../src/widget/watchlist';
import type { DataProvider, SymbolDescriptor } from '../src/core/ports/DataProvider';

beforeAll(() => {
    Element.prototype.animate ??= (() => ({ cancel() {}, finish() {}, addEventListener() {} })) as unknown as Element['animate'];
});

const mem = new Map<string, string>();
Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
        getItem: (k: string) => mem.get(k) ?? null,
        setItem: (k: string, v: string) => { mem.set(k, v); },
        removeItem: (k: string) => { mem.delete(k); },
        clear: () => { mem.clear(); },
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
    document.body.replaceChildren();
});

const settled = (): Promise<void> => new Promise((r) => setTimeout(r, 35));

describe('Coins picker star & + watchlist controls, watchlist search popup, and favorites order <-> marquee sync', () => {
    it('lets users favorite & + add coins from top-left Coins picker, opens Coins from Watchlist search, and syncs favorites order into marquee', async () => {
        disposers.push(registerWatchlistPanel());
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

        // 1. Open Coins section via top-left symbol button
        const topSymbolBtn = root.querySelector<HTMLButtonElement>('.vela-widget-symbol')!;
        expect(topSymbolBtn).not.toBeNull();
        topSymbolBtn.click();
        await settled();

        const dialog = root.querySelector<HTMLElement>('.vela-sp-dialog')!;
        expect(dialog.getAttribute('data-state')).toBe('open');

        // Star BTC, ETH, SOL in Coins section -> marquee updates live in exact favorite order
        const spRow = (ticker: string) =>
            [...dialog.querySelectorAll<HTMLElement>('.vela-sp-row')].find((r) => r.dataset.ticker === ticker)!;

        spRow('BTCUSDT').querySelector<HTMLButtonElement>('.vela-sp-star')!.click();
        spRow('ETHUSDT').querySelector<HTMLButtonElement>('.vela-sp-star')!.click();
        spRow('SOLUSDT').querySelector<HTMLButtonElement>('.vela-sp-star')!.click();
        await settled();

        expect(listWatchlistFavoriteTickers()).toEqual(['BTCUSDT', 'ETHUSDT', 'SOLUSDT']);
        const marqueeSyms = () =>
            [...root.querySelectorAll('.vela-wt-marquee-group:not([aria-hidden]) .vela-wt-marquee-chip')].map(
                (el) => el.getAttribute('data-ticker'),
            );
        expect(marqueeSyms()).toEqual(['BTCUSDT', 'ETHUSDT', 'SOLUSDT']);

        // Click '+' button on SUIUSDT inside Coins section -> adds to Watchlist without closing dialog
        const suiAddBtn = spRow('SUIUSDT').querySelector<HTMLButtonElement>('.vela-sp-wl-add')!;
        expect(suiAddBtn.dataset.added).toBe('0');
        suiAddBtn.click();
        await settled();
        expect(spRow('SUIUSDT').querySelector<HTMLButtonElement>('.vela-sp-wl-add')!.dataset.added).toBe('1');
        expect(dialog.getAttribute('data-state')).toBe('open');

        // Close Coins dialog cleanly
        dialog.querySelector<HTMLButtonElement>('.vela-sp-close')!.click();
        await settled();
        expect(dialog.getAttribute('data-state')).toBe('closed');

        // 2. Open right Watchlist panel -> confirm SUIUSDT was added, then click search bar to pop up Coins section
        root.querySelector<HTMLButtonElement>('.vela-sidebar-btn[data-id="watchlist"]')!.click();
        await settled();
        const wlPanel = root.querySelector<HTMLElement>('.vela-panel-watchlist')!;
        expect([...wlPanel.querySelectorAll('.vela-wl-ticker')].map((el) => el.textContent)).toContain('SUIUSDT');

        wlPanel.querySelector<HTMLInputElement>('.vela-wl-search')!.click();
        await settled();
        expect(dialog.getAttribute('data-state')).toBe('open');

        // Close dialog and verify Favorites tab order & drag-and-drop -> updates Marquee order directly
        dialog.querySelector<HTMLButtonElement>('.vela-sp-close')!.click();
        await settled();

        const favTab = wlPanel.querySelectorAll<HTMLButtonElement>('.vela-wl-tab')[1]!;
        favTab.click();
        await settled();

        const favRows = () => [...wlPanel.querySelectorAll<HTMLElement>('.vela-wl-row')];
        expect(favRows().map((r) => r.dataset.ticker)).toEqual(['BTCUSDT', 'ETHUSDT', 'SOLUSDT']);

        // Drag SOLUSDT before BTCUSDT inside Favorites
        const btcRow = favRows()[0]!;
        const solRow = favRows()[2]!;
        btcRow.getBoundingClientRect = () => ({ top: 100, bottom: 144, height: 44, left: 0, right: 300, width: 300, x: 0, y: 100, toJSON: () => ({}) });
        const dragEv = (type: string, clientY = 0) =>
            Object.assign(new Event(type, { bubbles: true, cancelable: true }), { clientY });

        solRow.dispatchEvent(dragEv('dragstart', 200));
        btcRow.dispatchEvent(dragEv('dragover', 105));
        btcRow.dispatchEvent(dragEv('drop', 105));
        solRow.dispatchEvent(dragEv('dragend', 105));
        await settled();

        expect(favRows().map((r) => r.dataset.ticker)).toEqual(['SOLUSDT', 'BTCUSDT', 'ETHUSDT']);
        expect(listWatchlistFavoriteTickers()).toEqual(['SOLUSDT', 'BTCUSDT', 'ETHUSDT']);
        expect(marqueeSyms()).toEqual(['SOLUSDT', 'BTCUSDT', 'ETHUSDT']);
    }, 15_000);
});
