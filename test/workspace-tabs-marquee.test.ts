// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it } from 'vitest';

(globalThis as { CSS?: unknown }).CSS ??= { escape: (v: string) => v };
(globalThis as { ResizeObserver?: unknown }).ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
};

import { WATCHLIST_CHANGE_EVENT } from '../src/widget/watchlist';
import { WorkspaceTabs } from '../src/widget/workspace-tabs';
import type { WorkspaceState } from '../src/state/document';

beforeAll(() => {
    Element.prototype.animate ??= (() => ({ cancel() {}, finish() {}, addEventListener() {} })) as unknown as Element['animate'];
});

const disposers: Array<() => void> = [];
afterEach(() => {
    for (const off of disposers.splice(0)) off();
    if (typeof localStorage !== 'undefined' && typeof localStorage.clear === 'function') {
        localStorage.clear();
    }
    document.body.replaceChildren();
});

const baseState: WorkspaceState = {
    version: 1,
    layout: '1',
    activeCellId: 'c1',
    timezone: 'UTC',
    charts: [{ id: 'c1', symbol: 'BTCUSDT', timeframe: '60', priceStyle: 'candles' }],
};

describe('Workspace tabs favorited crypto price marquee', () => {
    it('renders beside + new-tab button, adjusts with tabs, reacts to watchlist favorites, and switches charts on click', async () => {
        const mem = new Map<string, string>();
        Object.defineProperty(globalThis, 'localStorage', {
            configurable: true,
            value: {
                getItem: (k: string) => mem.get(k) ?? null,
                setItem: (k: string, v: string) => {
                    mem.set(k, v);
                },
                removeItem: (k: string) => mem.delete(k),
                clear: () => mem.clear(),
            },
        });

        const selectedSymbols: string[] = [];
        let openedWatchlist = 0;
        let stateSnapshot = baseState;

        const host = document.createElement('div');
        document.body.append(host);

        const tabs = new WorkspaceTabs({
            host,
            monoLayout: false,
            captureState: () => stateSnapshot,
            applyState: (st) => {
                stateSnapshot = st;
            },
            activeSymbol: () => stateSnapshot.charts[0]?.symbol ?? 'BTCUSDT',
            onPickDifferentTicker: () => undefined,
            onApplyLayout: () => undefined,
            onOpenWatchlist: () => {
                openedWatchlist += 1;
            },
            onSelectTicker: (ticker) => {
                selectedSymbols.push(ticker);
            },
            fetchQuote: async (ticker) => {
                if (ticker === 'BTCUSDT') return { price: 98_500.25, changePct: 2.34 };
                if (ticker === 'ETHUSDT') return { price: 3_420.5, changePct: -1.15 };
                return null;
            },
        });
        disposers.push(() => tabs.destroy());
        tabs.init(baseState);

        // Sits inside .vela-ws-tabs right after the + add button
        const bar = host.querySelector<HTMLElement>('.vela-ws-tabs')!;
        const addBtn = bar.querySelector<HTMLButtonElement>('.vela-wt-add')!;
        const marquee = bar.querySelector<HTMLElement>('.vela-wt-marquee')!;
        expect(addBtn.nextElementSibling).toBe(marquee);

        // Empty favorites shows clickable hint opening Watchlist
        const hintBtn = marquee.querySelector<HTMLButtonElement>('.vela-wt-marquee-empty')!;
        expect(hintBtn).not.toBeNull();
        hintBtn.click();
        expect(openedWatchlist).toBe(1);

        // Saving favorites triggers WATCHLIST_CHANGE_EVENT -> marquee populates and fetches live quotes
        mem.set('vela-watchlist', JSON.stringify({ favorites: ['BTCUSDT', 'ETHUSDT'] }));
        window.dispatchEvent(new CustomEvent(WATCHLIST_CHANGE_EVENT));
        await new Promise((r) => setTimeout(r, 20));

        const chips = [...marquee.querySelectorAll<HTMLButtonElement>('.vela-wt-marquee-chip')];
        expect(chips.length).toBe(4); // 2 items x 2 seamless loop groups
        expect(chips[0]?.textContent).toContain('BTC');
        expect(chips[0]?.textContent).toContain('$98,500.25');
        expect(chips[0]?.textContent).toContain('+2.34%');
        expect(chips[1]?.textContent).toContain('ETH');
        expect(chips[1]?.textContent).toContain('-1.15%');

        // Clicking a marquee coin chip selects that ticker on the chart
        chips[1]!.click();
        expect(selectedSymbols).toEqual(['ETHUSDT']);

        // Adding a new tab preserves marquee beside + and triggers size adjustment cleanly
        tabs.openNewTab({ showSetup: false });
        expect(bar.querySelectorAll('.vela-wt-tab')).toHaveLength(2);
        expect(bar.querySelector('.vela-wt-add')?.nextElementSibling).toBe(marquee);
    });
});
