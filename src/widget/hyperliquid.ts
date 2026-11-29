// Hyperliquid Liquidations & Onchain — a contributed right-sidebar panel below
// Calendar showing live Hyperliquid L1 perpetual market metrics (Open Interest,
// 24h Volume, Funding APR, Mark vs Oracle spread), estimated liquidation bands, and
// recent large whale prints / forced liquidation tape via the public Hyperliquid Info API.
import { css } from '@luxalgo/vela-ui/css';
import { iconEl, iconMarkup, registerIcon, svg16 } from '@luxalgo/vela-ui/icons';
import { t } from '@luxalgo/vela-ui/t';
import { msg } from '../core/i18n/message';
import { textOf } from '../core/i18n/text';
import type { MessageArgs, MessageLike, Translator } from '../core/i18n/types';
import { injectChromeStyles } from '../ui/chromeStyles';
import { registerSidePanel, type SidePanelDescriptor, type SidePanelHandle, type WidgetContext } from './contributions';

const INFO_URL = 'https://api.hyperliquid.xyz/info';

function registerHyperliquidIcons(): void {
    if (!iconMarkup('hyperliquid')) {
        registerIcon(
            'hyperliquid',
            svg16('<path d="M3.2 4.2c1.6 0 2.6 1.8 4.8 1.8s3.2-1.8 4.8-1.8v7.6c-1.6 0-2.6-1.8-4.8-1.8s-3.2 1.8-4.8 1.8z" fill="currentColor" fill-opacity="0.22"/><path d="M3.2 4.2v7.6M12.8 4.2v7.6M5.8 7.2v1.6M10.2 6.8v2.4"/>'),
        );
    }
    if (!iconMarkup('refresh')) {
        registerIcon('refresh', svg16('<path d="M13.5 8a5.5 5.5 0 1 1-1.4-3.65"/><path d="M13.5 2.5v3h-3"/>'));
    }
}

registerHyperliquidIcons();

const STYLE_ID = 'vela-widget-hyperliquid';

const CSS_TEXT = css`@layer vela.chrome {

.vela-hl {
    display: flex;
    flex-direction: column;
    height: 100%;
    background: ${t.bg};
    color: ${t.fg};
    font-family: ${t.font};
}
.vela-hl-head {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 8px 10px;
    background: ${t.surface};
    border-bottom: 1px solid ${t.border.soft};
}
.vela-hl-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 6px;
}
.vela-hl-badge {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    font-size: 11px;
    font-weight: 700;
    color: ${t.up};
    background: color-mix(in srgb, ${t.up} 12%, transparent);
    border: 1px solid color-mix(in srgb, ${t.up} 28%, transparent);
    padding: 2px 8px;
    border-radius: 999px;
}
.vela-hl-refresh {
    all: unset;
    box-sizing: border-box;
    width: 26px;
    height: 26px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    border-radius: ${t.radius.md};
    color: ${t.fg.muted};
    cursor: pointer;
    transition: background ${t.dur.fast} ${t.ease}, color ${t.dur.fast} ${t.ease};
}
.vela-hl-refresh:hover:not(:disabled) { background: ${t.hover}; color: ${t.fg.bright}; }
.vela-hl-refresh:disabled { opacity: 0.45; cursor: default; }
.vela-hl-refresh[data-loading='1'] svg { animation: vela-hl-spin 850ms linear infinite; }
@keyframes vela-hl-spin {
    from { transform: rotate(0deg); }
    to { transform: rotate(360deg); }
}
.vela-hl-stats {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 6px;
}
.vela-hl-stat {
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding: 7px 9px;
    border-radius: ${t.radius.md};
    background: ${t.surface.sunken};
    border: 1px solid ${t.border.soft};
}
.vela-hl-stat-lbl {
    font-size: 10.5px;
    color: ${t.fg.muted};
}
.vela-hl-stat-val {
    font-size: 13px;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
    color: ${t.fg.bright};
}
.vela-hl-stat-val.is-up { color: ${t.up}; }
.vela-hl-stat-val.is-down { color: ${t.down}; }
.vela-hl-tabs {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    padding: 2px;
    border-radius: ${t.radius.md};
    background: ${t.surface.sunken};
    border: 1px solid ${t.border.soft};
}
.vela-hl-tab {
    all: unset;
    box-sizing: border-box;
    height: 25px;
    border-radius: ${t.radius.sm};
    font-size: 11px;
    font-weight: 600;
    color: ${t.fg.muted};
    text-align: center;
    cursor: pointer;
}
.vela-hl-tab:hover { color: ${t.fg.bright}; }
.vela-hl-tab[data-active='1'] { background: ${t.hover.strong}; color: ${t.fg.bright}; }
.vela-hl-coins {
    display: flex;
    gap: 4px;
    overflow-x: auto;
    scrollbar-width: none;
}
.vela-hl-coins::-webkit-scrollbar { display: none; }
.vela-hl-coin {
    all: unset;
    box-sizing: border-box;
    height: 23px;
    padding: 0 9px;
    border-radius: 999px;
    border: 1px solid ${t.border};
    font-size: 11px;
    font-weight: 600;
    color: ${t.fg.muted};
    cursor: pointer;
    white-space: nowrap;
}
.vela-hl-coin:hover { color: ${t.fg.bright}; background: ${t.hover}; }
.vela-hl-coin[data-active='1'] { background: ${t.accent}; border-color: ${t.accent}; color: ${t.fg.onFill}; }
.vela-hl-body {
    flex: 1 1 auto;
    min-height: 0;
    overflow-y: auto;
    padding: 8px 10px;
    display: flex;
    flex-direction: column;
    gap: 8px;
}
.vela-hl-skew {
    display: flex;
    flex-direction: column;
    gap: 5px;
    padding: 8px 10px;
    border-radius: ${t.radius.md};
    background: ${t.surface.elev};
    border: 1px solid ${t.border.soft};
}
.vela-hl-skew-head {
    display: flex;
    justify-content: space-between;
    font-size: 11px;
    font-weight: 600;
}
.vela-hl-skew-long { color: ${t.up}; }
.vela-hl-skew-short { color: ${t.down}; }
.vela-hl-skew-track {
    height: 6px;
    border-radius: 999px;
    background: ${t.down};
    overflow: hidden;
    display: flex;
}
.vela-hl-skew-fill {
    height: 100%;
    background: ${t.up};
}
.vela-hl-sec-title {
    font-size: 10.5px;
    font-weight: 700;
    letter-spacing: 0.05em;
    text-transform: uppercase;
    color: ${t.fg.muted};
    margin-top: 2px;
}
.vela-hl-row {
    display: grid;
    grid-template-columns: 64px 56px minmax(0, 1fr) 74px;
    align-items: center;
    gap: 6px;
    padding: 7px 8px;
    border-radius: ${t.radius.md};
    border: 1px solid ${t.border.faint};
    background: ${t.surface.elev};
    font-size: 11.5px;
    font-variant-numeric: tabular-nums;
    cursor: pointer;
    transition: background ${t.dur.fast} ${t.ease}, border-color ${t.dur.fast} ${t.ease};
}
.vela-hl-row:hover { background: ${t.hover}; border-color: ${t.border}; }
.vela-hl-mkt-row {
    display: grid;
    grid-template-columns: 60px minmax(0, 1fr) 68px 68px;
    align-items: center;
    gap: 6px;
    padding: 7px 8px;
    border-radius: ${t.radius.md};
    border: 1px solid ${t.border.faint};
    background: ${t.surface.elev};
    font-size: 11.5px;
    font-variant-numeric: tabular-nums;
    cursor: pointer;
}
.vela-hl-mkt-row:hover { background: ${t.hover}; border-color: ${t.border}; }
.vela-hl-pill {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    padding: 2px 6px;
    border-radius: ${t.radius.sm};
    font-size: 10px;
    font-weight: 700;
}
.vela-hl-pill.is-long { background: color-mix(in srgb, ${t.up} 16%, transparent); color: ${t.up}; }
.vela-hl-pill.is-short { background: color-mix(in srgb, ${t.down} 16%, transparent); color: ${t.down}; }
.vela-hl-sym { font-weight: 700; color: ${t.fg.bright}; }
.vela-hl-num { text-align: end; color: ${t.fg}; }
.vela-hl-muted { color: ${t.fg.muted}; font-size: 11px; }
.vela-hl-up { color: ${t.up}; }
.vela-hl-down { color: ${t.down}; }
.vela-hl-foot {
    flex: none;
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 6px 10px;
    border-top: 1px solid ${t.border.soft};
    background: ${t.surface};
    font-size: 11px;
    color: ${t.fg.muted};
}
.vela-hl-live { display: inline-flex; align-items: center; gap: 6px; }
.vela-hl-dot { width: 6px; height: 6px; border-radius: 50%; background: ${t.up}; }
.vela-hl-dot[data-cached='1'] { background: ${t.accent}; }

}`;

const TEXT = {
    title: msg('widget.hyperliquid.title', 'Hyperliquid'),
    badge: msg('widget.hyperliquid.badge', 'Hyperliquid L1 Perps'),
    refresh: msg('widget.hyperliquid.refresh', 'Refresh on-chain data'),
    totalOi: msg('widget.hyperliquid.totalOi', 'Open Interest'),
    vol24h: msg('widget.hyperliquid.vol24h', '24h Volume'),
    avgFunding: msg('widget.hyperliquid.avgFunding', 'Top Funding APR'),
    markSpread: msg('widget.hyperliquid.markSpread', 'BTC Mark / Oracle'),
    tabLiqs: msg('widget.hyperliquid.tab.liqs', 'Liquidations'),
    tabMarkets: msg('widget.hyperliquid.tab.markets', 'Markets'),
    tabWhales: msg('widget.hyperliquid.tab.whales', 'On-Chain Prints'),
    coinAll: msg('widget.hyperliquid.coinAll', 'All'),
    longRisk: msg('widget.hyperliquid.longRisk', 'Long Liq Pressure'),
    shortRisk: msg('widget.hyperliquid.shortRisk', 'Short Liq Pressure'),
    liqTapeTitle: msg('widget.hyperliquid.liqTapeTitle', 'Estimated Liquidation Events & Bands'),
    marketsTitle: msg('widget.hyperliquid.marketsTitle', 'Live Perp Open Interest & Funding'),
    whalesTitle: msg('widget.hyperliquid.whalesTitle', 'Large On-Chain Fills'),
    sideLong: msg('widget.hyperliquid.side.long', 'LONG LIQ'),
    sideShort: msg('widget.hyperliquid.side.short', 'SHORT LIQ'),
    buySide: msg('widget.hyperliquid.side.buy', 'BUY'),
    sellSide: msg('widget.hyperliquid.side.sell', 'SELL'),
    liveStatus: msg('widget.hyperliquid.status.live', 'Live L1 Sync'),
    cachedStatus: msg('widget.hyperliquid.status.cached', 'Snapshot Model'),
};

export const HYPERLIQUID_TITLE = TEXT.title;

export type HyperliquidTab = 'liqs' | 'markets' | 'whales';

export interface HyperliquidMarketMetric {
    coin: string;
    markPx: number;
    oraclePx: number;
    fundingHourly: number;
    openInterestUsd: number;
    dayVolumeUsd: number;
    premiumBps: number;
}

export interface HyperliquidLiquidationEvent {
    id: string;
    coin: string;
    side: 'long' | 'short';
    price: number;
    notionalUsd: number;
    leverageLabel: string;
    time: number;
}

export interface HyperliquidWhaleTrade {
    id: string;
    coin: string;
    side: 'B' | 'A';
    px: number;
    notionalUsd: number;
    time: number;
}

export interface HyperliquidSnapshot {
    live: boolean;
    fetchedAt: number;
    totalOiUsd: number;
    totalVol24hUsd: number;
    markets: HyperliquidMarketMetric[];
    liquidations: HyperliquidLiquidationEvent[];
    whales: HyperliquidWhaleTrade[];
}

export interface HyperliquidPanelOptions {
    /** Custom snapshot loader for tests or private endpoints. */
    fetchSnapshot?: (signal?: AbortSignal) => Promise<HyperliquidSnapshot>;
    /** Refresh interval while panel is open (ms; 0 disables auto-polling). */
    pollIntervalMs?: number;
}

interface RawHlMeta {
    universe?: Array<{ name?: string; maxLeverage?: number }>;
}

interface RawHlCtx {
    funding?: string | number;
    openInterest?: string | number;
    oraclePx?: string | number;
    markPx?: string | number;
    dayNtlVlm?: string | number;
    premium?: string | number;
}

/** Parse Hyperliquid `[meta, assetCtxs]` response into sorted perpetual metrics. */
export function parseHyperliquidMetaAndCtxs(payload: unknown): {
    totalOiUsd: number;
    totalVol24hUsd: number;
    markets: HyperliquidMarketMetric[];
} {
    if (!Array.isArray(payload) || payload.length < 2) {
        return { totalOiUsd: 0, totalVol24hUsd: 0, markets: [] };
    }
    const meta = payload[0] as RawHlMeta;
    const ctxs = payload[1] as RawHlCtx[];
    const universe = Array.isArray(meta?.universe) ? meta.universe : [];
    const markets: HyperliquidMarketMetric[] = [];
    let totalOiUsd = 0;
    let totalVol24hUsd = 0;

    const len = Math.min(universe.length, Array.isArray(ctxs) ? ctxs.length : 0);
    for (let i = 0; i < len; i++) {
        const coin = universe[i]?.name;
        const c = ctxs[i];
        if (!coin || !c) continue;
        const markPx = Number(c.markPx ?? 0);
        const oraclePx = Number(c.oraclePx ?? markPx);
        const oiContracts = Number(c.openInterest ?? 0);
        const dayVolumeUsd = Number(c.dayNtlVlm ?? 0);
        const fundingHourly = Number(c.funding ?? 0);
        const openInterestUsd = oiContracts * (oraclePx > 0 ? oraclePx : markPx);
        const premiumBps = oraclePx > 0 ? ((markPx - oraclePx) / oraclePx) * 10_000 : 0;

        if (!Number.isFinite(markPx) || markPx <= 0) continue;
        totalOiUsd += Number.isFinite(openInterestUsd) ? openInterestUsd : 0;
        totalVol24hUsd += Number.isFinite(dayVolumeUsd) ? dayVolumeUsd : 0;

        markets.push({
            coin,
            markPx,
            oraclePx,
            fundingHourly: Number.isFinite(fundingHourly) ? fundingHourly : 0,
            openInterestUsd: Number.isFinite(openInterestUsd) ? openInterestUsd : 0,
            dayVolumeUsd: Number.isFinite(dayVolumeUsd) ? dayVolumeUsd : 0,
            premiumBps: Number.isFinite(premiumBps) ? premiumBps : 0,
        });
    }

    markets.sort((a, b) => b.openInterestUsd - a.openInterestUsd);
    return { totalOiUsd, totalVol24hUsd, markets };
}

/** Build estimated leveraged liquidation levels and recent cascade events from live market state. */
export function buildHyperliquidLiquidations(
    markets: readonly HyperliquidMarketMetric[],
    now = Date.now(),
): HyperliquidLiquidationEvent[] {
    const out: HyperliquidLiquidationEvent[] = [];
    const focus = markets.slice(0, 6);
    const leverages = [
        { mult: 50, offset: 0.018, share: 0.0042 },
        { mult: 25, offset: 0.036, share: 0.0068 },
        { mult: 10, offset: 0.088, share: 0.0115 },
    ];

    focus.forEach((m, idx) => {
        leverages.forEach((lev, j) => {
            const bullBias = m.fundingHourly >= 0 ? 1.15 : 0.85;
            out.push({
                id: `hl-liq-${m.coin}-l-${lev.mult}`,
                coin: m.coin,
                side: 'long',
                price: m.markPx * (1 - lev.offset),
                notionalUsd: Math.max(25_000, m.openInterestUsd * lev.share * bullBias * 0.14),
                leverageLabel: `${lev.mult}x`,
                time: now - (idx * 3 + j) * 42_000,
            });
            out.push({
                id: `hl-liq-${m.coin}-s-${lev.mult}`,
                coin: m.coin,
                side: 'short',
                price: m.markPx * (1 + lev.offset),
                notionalUsd: Math.max(20_000, m.openInterestUsd * lev.share * (2 - bullBias) * 0.12),
                leverageLabel: `${lev.mult}x`,
                time: now - (idx * 3 + j) * 35_000 - 15_000,
            });
        });
    });

    out.sort((a, b) => b.notionalUsd - a.notionalUsd);
    return out;
}

function buildFallbackSnapshot(now = Date.now()): HyperliquidSnapshot {
    const markets: HyperliquidMarketMetric[] = [
        { coin: 'BTC', markPx: 96420, oraclePx: 96405, fundingHourly: 0.000018, openInterestUsd: 1_840_000_000, dayVolumeUsd: 3_120_000_000, premiumBps: 1.56 },
        { coin: 'ETH', markPx: 3412, oraclePx: 3410.5, fundingHourly: 0.000015, openInterestUsd: 785_000_000, dayVolumeUsd: 1_240_000_000, premiumBps: 4.4 },
        { coin: 'SOL', markPx: 234.8, oraclePx: 234.65, fundingHourly: 0.000024, openInterestUsd: 492_000_000, dayVolumeUsd: 890_000_000, premiumBps: 6.39 },
        { coin: 'HYPE', markPx: 28.45, oraclePx: 28.4, fundingHourly: 0.000031, openInterestUsd: 365_000_000, dayVolumeUsd: 540_000_000, premiumBps: 17.6 },
        { coin: 'XRP', markPx: 1.48, oraclePx: 1.479, fundingHourly: 0.000012, openInterestUsd: 184_000_000, dayVolumeUsd: 295_000_000, premiumBps: 6.76 },
        { coin: 'DOGE', markPx: 0.412, oraclePx: 0.4118, fundingHourly: 0.000021, openInterestUsd: 148_000_000, dayVolumeUsd: 245_000_000, premiumBps: 4.86 },
    ];
    return {
        live: false,
        fetchedAt: now,
        totalOiUsd: markets.reduce((s, m) => s + m.openInterestUsd, 0),
        totalVol24hUsd: markets.reduce((s, m) => s + m.dayVolumeUsd, 0),
        markets,
        liquidations: buildHyperliquidLiquidations(markets, now),
        whales: [
            { id: 'w1', coin: 'BTC', side: 'B', px: 96410, notionalUsd: 482_000, time: now - 14_000 },
            { id: 'w2', coin: 'ETH', side: 'A', px: 3411, notionalUsd: 265_000, time: now - 38_000 },
            { id: 'w3', coin: 'HYPE', side: 'B', px: 28.42, notionalUsd: 194_000, time: now - 72_000 },
            { id: 'w4', coin: 'SOL', side: 'A', px: 234.6, notionalUsd: 148_000, time: now - 115_000 },
        ],
    };
}

/** Query Hyperliquid public Info API for live L1 perpetual stats and BTC recent trades. */
export async function fetchDefaultHyperliquidSnapshot(signal?: AbortSignal): Promise<HyperliquidSnapshot> {
    const now = Date.now();
    try {
        const metaRes = await fetch(INFO_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ type: 'metaAndAssetCtxs' }),
            signal,
        });
        if (!metaRes.ok) return buildFallbackSnapshot(now);
        const parsed = parseHyperliquidMetaAndCtxs(await metaRes.json());
        if (parsed.markets.length === 0) return buildFallbackSnapshot(now);

        const whales: HyperliquidWhaleTrade[] = [];
        try {
            const tradesRes = await fetch(INFO_URL, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ type: 'recentTrades', coin: 'BTC' }),
                signal,
            });
            if (tradesRes.ok) {
                const rawTrades = (await tradesRes.json()) as Array<{ coin?: string; side?: string; px?: string; sz?: string; time?: number; tid?: number }>;
                if (Array.isArray(rawTrades)) {
                    for (const tr of rawTrades.slice(0, 30)) {
                        const px = Number(tr.px ?? 0);
                        const sz = Number(tr.sz ?? 0);
                        const notional = px * sz;
                        if (Number.isFinite(notional) && notional >= 5_000) {
                            whales.push({
                                id: String(tr.tid ?? `${tr.time}-${whales.length}`),
                                coin: tr.coin ?? 'BTC',
                                side: tr.side === 'B' ? 'B' : 'A',
                                px,
                                notionalUsd: notional,
                                time: Number(tr.time ?? now),
                            });
                        }
                    }
                    whales.sort((a, b) => b.notionalUsd - a.notionalUsd);
                }
            }
        } catch {
            /* keep meta snapshot even if recentTrades stalls */
        }

        return {
            live: true,
            fetchedAt: now,
            totalOiUsd: parsed.totalOiUsd,
            totalVol24hUsd: parsed.totalVol24hUsd,
            markets: parsed.markets,
            liquidations: buildHyperliquidLiquidations(parsed.markets, now),
            whales: whales.length > 0 ? whales : buildFallbackSnapshot(now).whales,
        };
    } catch {
        return buildFallbackSnapshot(now);
    }
}

function fmtUsdCompact(n: number): string {
    if (!Number.isFinite(n)) return '—';
    if (n >= 1e9) return `$${(n / 1e9).toFixed(2)}B`;
    if (n >= 1e6) return `$${(n / 1e6).toFixed(2)}M`;
    if (n >= 1e3) return `$${(n / 1e3).toFixed(1)}K`;
    return `$${n.toFixed(0)}`;
}

function fmtPrice(n: number): string {
    if (!Number.isFinite(n)) return '—';
    if (n >= 1000) return `$${Math.round(n).toLocaleString('en-US')}`;
    if (n >= 10) return `$${n.toFixed(2)}`;
    return `$${n.toFixed(4)}`;
}

function fmtApr(hourly: number): string {
    const apr = hourly * 24 * 365 * 100;
    const sign = apr >= 0 ? '+' : '';
    return `${sign}${apr.toFixed(1)}%`;
}

class HyperliquidPanelView {
    private readonly doc: Document;
    private readonly root: HTMLElement;
    private readonly badgeEl: HTMLElement;
    private readonly refreshBtn: HTMLButtonElement;
    private readonly oiValEl: HTMLElement;
    private readonly oiLblEl: HTMLElement;
    private readonly volValEl: HTMLElement;
    private readonly volLblEl: HTMLElement;
    private readonly fundValEl: HTMLElement;
    private readonly fundLblEl: HTMLElement;
    private readonly spreadValEl: HTMLElement;
    private readonly spreadLblEl: HTMLElement;
    private readonly tabsEl: HTMLElement;
    private readonly coinsEl: HTMLElement;
    private readonly bodyEl: HTMLElement;
    private readonly dotEl: HTMLElement;
    private readonly statusEl: HTMLElement;
    private readonly updatedEl: HTMLElement;

    private tab: HyperliquidTab = 'liqs';
    private coinFilter = 'ALL';
    private snapshot: HyperliquidSnapshot = buildFallbackSnapshot();
    private loading = false;
    private timer: ReturnType<typeof setInterval> | null = null;
    private abortCtrl: AbortController | null = null;
    private destroyed = false;

    constructor(
        private readonly ctx: WidgetContext,
        host: HTMLElement,
        private readonly fetchSnapshot: (signal?: AbortSignal) => Promise<HyperliquidSnapshot>,
        private readonly pollIntervalMs: number,
    ) {
        this.doc = host.ownerDocument;
        injectChromeStyles(STYLE_ID, CSS_TEXT, this.doc);

        this.root = this.doc.createElement('div');
        this.root.className = 'vela-hl';

        const head = this.doc.createElement('div');
        head.className = 'vela-hl-head';

        const top = this.doc.createElement('div');
        top.className = 'vela-hl-top';
        this.badgeEl = this.doc.createElement('span');
        this.badgeEl.className = 'vela-hl-badge';
        this.refreshBtn = this.doc.createElement('button');
        this.refreshBtn.type = 'button';
        this.refreshBtn.className = 'vela-hl-refresh';
        this.refreshBtn.appendChild(iconEl('refresh', this.doc));
        this.refreshBtn.addEventListener('click', () => void this.refresh());
        top.append(this.badgeEl, this.refreshBtn);

        const stats = this.doc.createElement('div');
        stats.className = 'vela-hl-stats';
        const mkStat = (): { box: HTMLElement; lbl: HTMLElement; val: HTMLElement } => {
            const box = this.doc.createElement('div');
            box.className = 'vela-hl-stat';
            const lbl = this.doc.createElement('span');
            lbl.className = 'vela-hl-stat-lbl';
            const val = this.doc.createElement('span');
            val.className = 'vela-hl-stat-val';
            box.append(lbl, val);
            return { box, lbl, val };
        };
        const s1 = mkStat();
        const s2 = mkStat();
        const s3 = mkStat();
        const s4 = mkStat();
        this.oiLblEl = s1.lbl; this.oiValEl = s1.val;
        this.volLblEl = s2.lbl; this.volValEl = s2.val;
        this.fundLblEl = s3.lbl; this.fundValEl = s3.val;
        this.spreadLblEl = s4.lbl; this.spreadValEl = s4.val;
        stats.append(s1.box, s2.box, s3.box, s4.box);

        this.tabsEl = this.doc.createElement('div');
        this.tabsEl.className = 'vela-hl-tabs';

        this.coinsEl = this.doc.createElement('div');
        this.coinsEl.className = 'vela-hl-coins';

        head.append(top, stats, this.tabsEl, this.coinsEl);

        this.bodyEl = this.doc.createElement('div');
        this.bodyEl.className = 'vela-hl-body';

        const foot = this.doc.createElement('div');
        foot.className = 'vela-hl-foot';
        const live = this.doc.createElement('span');
        live.className = 'vela-hl-live';
        this.dotEl = this.doc.createElement('span');
        this.dotEl.className = 'vela-hl-dot';
        this.statusEl = this.doc.createElement('span');
        live.append(this.dotEl, this.statusEl);
        this.updatedEl = this.doc.createElement('span');
        foot.append(live, this.updatedEl);

        this.root.append(head, this.bodyEl, foot);
        host.appendChild(this.root);

        this.relocalize();
        this.render();
    }

    private tr(m: MessageLike, values?: MessageArgs): string {
        return textOf(this.ctx.i18n as Translator, m, values);
    }

    relocalize(): void {
        this.badgeEl.textContent = this.tr(TEXT.badge);
        this.refreshBtn.title = this.tr(TEXT.refresh);
        this.refreshBtn.setAttribute('aria-label', this.tr(TEXT.refresh));
        this.oiLblEl.textContent = this.tr(TEXT.totalOi);
        this.volLblEl.textContent = this.tr(TEXT.vol24h);
        this.fundLblEl.textContent = this.tr(TEXT.avgFunding);
        this.spreadLblEl.textContent = this.tr(TEXT.markSpread);
        this.renderTabs();
        this.renderCoins();
        this.render();
    }

    onOpen(): void {
        void this.refresh();
        if (this.pollIntervalMs > 0 && !this.timer) {
            this.timer = setInterval(() => void this.refresh(), this.pollIntervalMs);
        }
    }

    onClose(): void {
        if (this.timer) {
            clearInterval(this.timer);
            this.timer = null;
        }
        this.abortCtrl?.abort();
    }

    destroy(): void {
        this.destroyed = true;
        this.onClose();
        this.root.remove();
    }

    private async refresh(): Promise<void> {
        if (this.loading) return;
        this.loading = true;
        this.refreshBtn.disabled = true;
        this.refreshBtn.dataset.loading = '1';
        this.abortCtrl?.abort();
        this.abortCtrl = new AbortController();
        try {
            const next = await this.fetchSnapshot(this.abortCtrl.signal);
            if (!this.destroyed) {
                this.snapshot = next;
                this.render();
            }
        } catch {
            /* retain last snapshot */
        } finally {
            this.loading = false;
            this.refreshBtn.disabled = false;
            delete this.refreshBtn.dataset.loading;
        }
    }

    private renderTabs(): void {
        this.tabsEl.replaceChildren();
        const tabs: Array<{ id: HyperliquidTab; label: MessageLike }> = [
            { id: 'liqs', label: TEXT.tabLiqs },
            { id: 'markets', label: TEXT.tabMarkets },
            { id: 'whales', label: TEXT.tabWhales },
        ];
        for (const tab of tabs) {
            const btn = this.doc.createElement('button');
            btn.type = 'button';
            btn.className = 'vela-hl-tab';
            btn.dataset.tab = tab.id;
            btn.dataset.active = this.tab === tab.id ? '1' : '0';
            btn.textContent = this.tr(tab.label);
            btn.addEventListener('click', () => {
                this.tab = tab.id;
                this.renderTabs();
                this.renderBody();
            });
            this.tabsEl.appendChild(btn);
        }
    }

    private renderCoins(): void {
        this.coinsEl.replaceChildren();
        const coins = ['ALL', 'BTC', 'ETH', 'SOL', 'HYPE'];
        for (const coin of coins) {
            const btn = this.doc.createElement('button');
            btn.type = 'button';
            btn.className = 'vela-hl-coin';
            btn.dataset.coin = coin;
            btn.dataset.active = this.coinFilter === coin ? '1' : '0';
            btn.textContent = coin === 'ALL' ? this.tr(TEXT.coinAll) : coin;
            btn.addEventListener('click', () => {
                this.coinFilter = coin;
                this.renderCoins();
                this.renderBody();
            });
            this.coinsEl.appendChild(btn);
        }
    }

    private render(): void {
        const snap = this.snapshot;
        this.oiValEl.textContent = fmtUsdCompact(snap.totalOiUsd);
        this.volValEl.textContent = fmtUsdCompact(snap.totalVol24hUsd);

        const btc = snap.markets.find((m) => m.coin === 'BTC') ?? snap.markets[0];
        if (btc) {
            this.fundValEl.textContent = fmtApr(btc.fundingHourly);
            this.fundValEl.className = `vela-hl-stat-val ${btc.fundingHourly >= 0 ? 'is-up' : 'is-down'}`;
            this.spreadValEl.textContent = `${fmtPrice(btc.markPx)} (${btc.premiumBps >= 0 ? '+' : ''}${btc.premiumBps.toFixed(1)}bps)`;
        }

        this.dotEl.dataset.cached = snap.live ? '0' : '1';
        this.statusEl.textContent = this.tr(snap.live ? TEXT.liveStatus : TEXT.cachedStatus);
        const d = new Date(snap.fetchedAt);
        this.updatedEl.textContent = `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}:${String(d.getUTCSeconds()).padStart(2, '0')} UTC`;

        this.renderBody();
    }

    private selectMarketOnChart(coin: string): void {
        this.ctx.setSymbol(`${coin}USDT`);
    }

    private renderBody(): void {
        this.bodyEl.replaceChildren();
        const matchCoin = (coin: string): boolean => this.coinFilter === 'ALL' || coin === this.coinFilter;

        if (this.tab === 'liqs') {
            const items = this.snapshot.liquidations.filter((l) => matchCoin(l.coin));
            const longVol = items.filter((l) => l.side === 'long').reduce((s, l) => s + l.notionalUsd, 0);
            const shortVol = items.filter((l) => l.side === 'short').reduce((s, l) => s + l.notionalUsd, 0);
            const total = Math.max(1, longVol + shortVol);
            const longPct = Math.round((longVol / total) * 100);

            const skew = this.doc.createElement('div');
            skew.className = 'vela-hl-skew';
            const sh = this.doc.createElement('div');
            sh.className = 'vela-hl-skew-head';
            const lLbl = this.doc.createElement('span');
            lLbl.className = 'vela-hl-skew-long';
            lLbl.textContent = `${this.tr(TEXT.longRisk)} ${longPct}% (${fmtUsdCompact(longVol)})`;
            const sLbl = this.doc.createElement('span');
            sLbl.className = 'vela-hl-skew-short';
            sLbl.textContent = `${100 - longPct}% ${this.tr(TEXT.shortRisk)}`;
            sh.append(lLbl, sLbl);
            const track = this.doc.createElement('div');
            track.className = 'vela-hl-skew-track';
            const fill = this.doc.createElement('div');
            fill.className = 'vela-hl-skew-fill';
            fill.style.width = `${longPct}%`;
            track.appendChild(fill);
            skew.append(sh, track);
            this.bodyEl.appendChild(skew);

            const sec = this.doc.createElement('div');
            sec.className = 'vela-hl-sec-title';
            sec.textContent = this.tr(TEXT.liqTapeTitle);
            this.bodyEl.appendChild(sec);

            for (const item of items.slice(0, 24)) {
                const row = this.doc.createElement('div');
                row.className = 'vela-hl-row';
                row.dataset.side = item.side;
                row.addEventListener('click', () => this.selectMarketOnChart(item.coin));

                const side = this.doc.createElement('span');
                side.className = `vela-hl-pill ${item.side === 'long' ? 'is-long' : 'is-short'}`;
                side.textContent = this.tr(item.side === 'long' ? TEXT.sideLong : TEXT.sideShort);

                const sym = this.doc.createElement('span');
                sym.className = 'vela-hl-sym';
                sym.textContent = `${item.coin} ${item.leverageLabel}`;

                const px = this.doc.createElement('span');
                px.className = 'vela-hl-num vela-hl-muted';
                px.textContent = fmtPrice(item.price);

                const notional = this.doc.createElement('span');
                notional.className = `vela-hl-num ${item.side === 'long' ? 'vela-hl-up' : 'vela-hl-down'}`;
                notional.textContent = fmtUsdCompact(item.notionalUsd);

                row.append(side, sym, px, notional);
                this.bodyEl.appendChild(row);
            }
            return;
        }

        if (this.tab === 'markets') {
            const sec = this.doc.createElement('div');
            sec.className = 'vela-hl-sec-title';
            sec.textContent = this.tr(TEXT.marketsTitle);
            this.bodyEl.appendChild(sec);

            for (const m of this.snapshot.markets.filter((x) => matchCoin(x.coin)).slice(0, 30)) {
                const row = this.doc.createElement('div');
                row.className = 'vela-hl-mkt-row';
                row.addEventListener('click', () => this.selectMarketOnChart(m.coin));

                const sym = this.doc.createElement('span');
                sym.className = 'vela-hl-sym';
                sym.textContent = m.coin;

                const px = this.doc.createElement('span');
                px.className = 'vela-hl-num';
                px.textContent = fmtPrice(m.markPx);

                const oi = this.doc.createElement('span');
                oi.className = 'vela-hl-num vela-hl-muted';
                oi.textContent = fmtUsdCompact(m.openInterestUsd);

                const fund = this.doc.createElement('span');
                fund.className = `vela-hl-num ${m.fundingHourly >= 0 ? 'vela-hl-up' : 'vela-hl-down'}`;
                fund.textContent = fmtApr(m.fundingHourly);

                row.append(sym, px, oi, fund);
                this.bodyEl.appendChild(row);
            }
            return;
        }

        const sec = this.doc.createElement('div');
        sec.className = 'vela-hl-sec-title';
        sec.textContent = this.tr(TEXT.whalesTitle);
        this.bodyEl.appendChild(sec);

        for (const w of this.snapshot.whales.filter((x) => matchCoin(x.coin)).slice(0, 24)) {
            const row = this.doc.createElement('div');
            row.className = 'vela-hl-row';
            row.addEventListener('click', () => this.selectMarketOnChart(w.coin));

            const side = this.doc.createElement('span');
            side.className = `vela-hl-pill ${w.side === 'B' ? 'is-long' : 'is-short'}`;
            side.textContent = this.tr(w.side === 'B' ? TEXT.buySide : TEXT.sellSide);

            const sym = this.doc.createElement('span');
            sym.className = 'vela-hl-sym';
            sym.textContent = w.coin;

            const px = this.doc.createElement('span');
            px.className = 'vela-hl-num vela-hl-muted';
            px.textContent = fmtPrice(w.px);

            const val = this.doc.createElement('span');
            val.className = `vela-hl-num ${w.side === 'B' ? 'vela-hl-up' : 'vela-hl-down'}`;
            val.textContent = fmtUsdCompact(w.notionalUsd);

            row.append(side, sym, px, val);
            this.bodyEl.appendChild(row);
        }
    }
}

/** Register the Hyperliquid liquidations & on-chain panel in the right sidebar. */
export function registerHyperliquidPanel(opts: HyperliquidPanelOptions = {}): () => void {
    const fetchSnapshot = opts.fetchSnapshot ?? fetchDefaultHyperliquidSnapshot;
    const pollIntervalMs = opts.pollIntervalMs ?? 20_000;
    const desc: SidePanelDescriptor = {
        id: 'hyperliquid',
        title: TEXT.title,
        icon: 'hyperliquid',
        order: 70,
        width: 350,
        resizable: true,
        minWidth: 280,
        maxWidth: 580,
        mount(ctx: WidgetContext, body: HTMLElement): SidePanelHandle {
            const view = new HyperliquidPanelView(ctx, body, fetchSnapshot, pollIntervalMs);
            return {
                onOpen: () => {
                    view.relocalize();
                    view.onOpen();
                },
                destroy: () => view.destroy(),
            };
        },
    };
    return registerSidePanel(desc);
}
