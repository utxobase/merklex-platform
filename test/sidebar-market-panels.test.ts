// @vitest-environment jsdom
// Right-sidebar market intelligence panels (Hyperliquid L1 Liquidations & On-Chain and
// CoinGlass BTC-only Liquidation Heatmap): ordering directly below News/Events, uniform 26px
// sidebar icon sizing & spacing, data parsing, interactive filtering, and alert creation.
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

(globalThis as { CSS?: unknown }).CSS ??= { escape: (v: string) => v };
(globalThis as { ResizeObserver?: unknown }).ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
};

import { VelaWorkspace } from '../src/workspace/VelaWorkspace';
import { registerWatchlistPanel } from '../src/widget/watchlist';
import { registerPineEditorPanel } from '../src/widget/pine-editor-panel';
import { registerNewsPanel } from '../src/widget/news';
import { registerEventsPanel } from '../src/widget/events';
import {
    buildHyperliquidLiquidations,
    parseHyperliquidMetaAndCtxs,
    registerHyperliquidPanel,
    type HyperliquidSnapshot,
} from '../src/widget/hyperliquid';
import {
    buildBtcLiquidationHeatmap,
    registerCoinglassPanel,
    type BtcHeatmapModelId,
    type BtcHeatmapWindow,
} from '../src/widget/coinglass';
import { listPriceAlerts, clearPriceAlerts } from '../src/widget/price-alerts';

beforeAll(() => {
    Element.prototype.animate ??= (() => ({ cancel() {}, finish() {}, addEventListener() {} })) as unknown as Element['animate'];
});

const disposers: Array<() => void> = [];
afterEach(() => {
    for (const off of disposers.splice(0)) off();
    clearPriceAlerts();
    vi.restoreAllMocks();
    document.body.replaceChildren();
    document.head.replaceChildren();
});

const flush = (): Promise<void> => new Promise((r) => setTimeout(r, 20));

describe('Hyperliquid & CoinGlass pure models', () => {
    it('parses Hyperliquid metaAndAssetCtxs and derives liquidation clusters', () => {
        const parsed = parseHyperliquidMetaAndCtxs([
            { universe: [{ name: 'BTC' }, { name: 'HYPE' }] },
            [
                { markPx: '96000', oraclePx: '95990', funding: '0.00002', openInterest: '15000', dayNtlVlm: '2100000000' },
                { markPx: '28.5', oraclePx: '28.45', funding: '0.00004', openInterest: '9000000', dayNtlVlm: '420000000' },
            ],
        ]);
        expect(parsed.markets).toHaveLength(2);
        expect(parsed.markets[0]!.coin).toBe('BTC');
        expect(parsed.totalOiUsd).toBeGreaterThan(1_000_000_000);
        const liqs = buildHyperliquidLiquidations(parsed.markets, 1_700_000_000_000);
        expect(liqs.some((l) => l.coin === 'BTC' && l.side === 'short')).toBe(true);
        expect(liqs.some((l) => l.coin === 'HYPE' && l.side === 'long')).toBe(true);
    });

    it('builds BTC-only liquidation heatmap matrix with short & long magnet peaks', () => {
        const bars = Array.from({ length: 24 }, (_, i) => ({
            time: 1_700_000_000_000 + i * 1_800_000,
            open: 95_000 + i * 25,
            high: 95_200 + i * 25,
            low: 94_850 + i * 25,
            close: 95_050 + i * 25,
            volume: 1800,
        }));
        const model = buildBtcLiquidationHeatmap(bars, '24h', 8_500_000_000, 1.25, true);
        expect(model.spotPrice).toBeCloseTo(95_050 + 23 * 25, 4);
        expect(model.clusters.some((c) => c.side === 'short')).toBe(true);
        expect(model.clusters.some((c) => c.side === 'long')).toBe(true);
        expect(model.maxCellUsd).toBeGreaterThan(0);
    });
});

describe('Right-sidebar Hyperliquid & CoinGlass panels and uniform icon layout', () => {
    it('excludes calendar, orders Hyperliquid & CoinGlass below Events with enlarged uniform 26px icons, and drives panel interactions', async () => {
        const hlFixture: HyperliquidSnapshot = {
            live: true,
            fetchedAt: Date.UTC(2026, 10, 27, 9, 0, 0),
            totalOiUsd: 3_420_000_000,
            totalVol24hUsd: 6_180_000_000,
            markets: [
                { coin: 'BTC', markPx: 96500, oraclePx: 96490, fundingHourly: 0.000018, openInterestUsd: 1_900_000_000, dayVolumeUsd: 3_200_000_000, premiumBps: 1.04 },
                { coin: 'ETH', markPx: 3420, oraclePx: 3418, fundingHourly: 0.000022, openInterestUsd: 840_000_000, dayVolumeUsd: 1_400_000_000, premiumBps: 5.85 },
            ],
            liquidations: [
                { id: 'l1', coin: 'BTC', side: 'short', price: 98100, notionalUsd: 12_400_000, leverageLabel: '50x', time: 1_700_000_000_000 },
                { id: 'l2', coin: 'ETH', side: 'long', price: 3290, notionalUsd: 6_800_000, leverageLabel: '25x', time: 1_700_000_000_000 },
            ],
            whales: [
                { id: 'w1', coin: 'ETH', side: 'B', px: 3419, notionalUsd: 420_000, time: 1_700_000_000_000 },
            ],
        };

        const heatmapRequests: Array<{ win: BtcHeatmapWindow; modelId: BtcHeatmapModelId }> = [];
        disposers.push(
            registerWatchlistPanel(),
            registerPineEditorPanel(),
            registerNewsPanel({ pollIntervalMs: 0, fetchFeed: async () => [] }),
            registerEventsPanel({ fetchEvents: async () => [] }),
            registerHyperliquidPanel({ pollIntervalMs: 0, fetchSnapshot: async () => hlFixture }),
            registerCoinglassPanel({
                fetchHeatmap: async (win, modelId) => {
                    heatmapRequests.push({ win, modelId });
                    return buildBtcLiquidationHeatmap([], win, 9_200_000_000, 1.22, true, Date.now(), modelId);
                },
            }),
        );

        const host = document.createElement('div');
        document.body.append(host);
        const ws = new VelaWorkspace(host, {
            layout: '1',
            layoutMode: 'desktop',
            sidebar: true,
            symbol: 'mock:BTCUSDT',
            providers: { mock: () => ({ getBars: async () => [] }) },
        });
        disposers.push(() => ws.destroy());

        const root = host.querySelector<HTMLElement>('.vela-workspace')!;
        const topBtns = [...root.querySelectorAll<HTMLButtonElement>('.vela-sidebar [data-section="top"] .vela-sidebar-btn')];
        expect(topBtns.map((b) => b.dataset.id)).toEqual([
            'watchlist',
            'pineEditor',
            'news',
            'events',
            'hyperliquid',
            'coinglass',
        ]);
        expect(root.querySelector('.vela-sidebar-btn[data-id="calendar"]')).toBeNull();

        // Sidebar width, button size (40px), 26px icons, and uniform 10px section/group spacing
        const css = [...document.head.querySelectorAll('style')].map((s) => s.textContent ?? '').join('\n');
        expect(css).toMatch(/\.vela-sidebar-btn\s*\{[^}]*width:\s*40px;\s*height:\s*40px;[^}]*font-size:\s*26px;/);
        expect(css).toMatch(/\.vela-sidebar-btn \.vela-icon\s*\{[^}]*width:\s*26px;\s*height:\s*26px;/);
        expect(css).toMatch(/\.vela-sidebar-section,\s*\.vela-sidebar-group\s*\{[^}]*gap:\s*10px;\s*\}/);

        // 1. Open Hyperliquid panel, verify live L1 stats, filter ETH, click ETH whale print
        topBtns[4]!.click();
        await flush();
        const hlPanel = root.querySelector<HTMLElement>('.vela-panel-hyperliquid')!;
        expect(hlPanel.hidden).toBe(false);
        expect(hlPanel.textContent).toContain('$3.42B');
        hlPanel.querySelector<HTMLButtonElement>('.vela-hl-coin[data-coin="ETH"]')!.click();
        expect(hlPanel.querySelectorAll('.vela-hl-row')).toHaveLength(1);
        hlPanel.querySelector<HTMLButtonElement>('.vela-hl-tab[data-tab="whales"]')!.click();
        hlPanel.querySelector<HTMLElement>('.vela-hl-row')!.click();
        expect(ws.active.symbol).toContain('ETHUSDT');

        // 2. Open CoinGlass BTC Heatmap panel, switch window to 7D and Model 2, inspect key levels & add alert
        topBtns[5]!.click();
        await flush();
        const cgPanel = root.querySelector<HTMLElement>('.vela-panel-coinglass')!;
        expect(cgPanel.hidden).toBe(false);
        // Opens expanded to full chart workspace with wide 2-column matrix + HUD telemetry
        expect(cgPanel.dataset.maximized).toBe('1');
        expect(cgPanel.querySelector<HTMLElement>('.vela-cg')?.dataset.wide).toBe('1');
        expect(cgPanel.querySelector('.vela-cg-hud')?.textContent).toContain('OI');
        expect(cgPanel.textContent).toContain('Binance BTCUSDT Liquidation Heatmap');
        expect(cgPanel.textContent).toContain('Key liquidation levels');
        expect(cgPanel.textContent).toContain('Market overview');
        cgPanel.querySelector<HTMLButtonElement>('.vela-cg-tf[data-tf="7d"]')!.click();
        await flush();
        cgPanel.querySelector<HTMLButtonElement>('.vela-cg-seg-btn[data-model="m2"]')!.click();
        await flush();
        expect(heatmapRequests).toEqual([
            { win: '24h', modelId: 'm1' },
            { win: '7d', modelId: 'm1' },
            { win: '7d', modelId: 'm2' },
        ]);

        const addAlertBtn = cgPanel.querySelector<HTMLButtonElement>('.vela-cg-alert-btn')!;
        expect(addAlertBtn).not.toBeNull();
        addAlertBtn.click();
        expect(addAlertBtn.textContent).toBe('Added');
        expect(listPriceAlerts(ws.active.symbol).length).toBe(1);
    });
});
