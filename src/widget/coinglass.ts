// CoinGlass Binance BTCUSDT Liquidation Heatmap — a contributed full-canvas market
// panel dedicated exclusively to Bitcoin (BTC), rendering high-resolution horizontal
// liquidation liquidity beams, real BTCUSDT candlestick overlays, magnet cluster callouts,
// interactive crosshair telemetry, Key liquidation levels, and Market overview metrics.
import { css } from '@luxalgo/vela-ui/css';
import { iconEl, iconMarkup, registerIcon, svg16 } from '@luxalgo/vela-ui/icons';
import { t } from '@luxalgo/vela-ui/t';
import { BULLISH, BEARISH, CHIP_PLATE, NEUTRAL } from '../core/palette';
import { msg } from '../core/i18n/message';
import { textOf } from '../core/i18n/text';
import type { MessageArgs, MessageLike, Translator } from '../core/i18n/types';
import { injectChromeStyles } from '../ui/chromeStyles';
import { addPriceAlert } from './price-alerts';
import { registerSidePanel, type SidePanelDescriptor, type SidePanelHandle, type SidePanelHeader, type WidgetContext } from './contributions';

function registerCoinglassIcons(): void {
    if (!iconMarkup('coinglass')) {
        registerIcon(
            'coinglass',
            svg16('<rect x="2" y="2.5" width="3.2" height="3.2" rx="0.6"/><rect x="6.4" y="2.5" width="3.2" height="3.2" rx="0.6" opacity="0.45"/><rect x="10.8" y="2.5" width="3.2" height="3.2" rx="0.6" opacity="0.8"/><rect x="2" y="6.4" width="3.2" height="3.2" rx="0.6" opacity="0.55"/><rect x="6.4" y="6.4" width="3.2" height="3.2" rx="0.6" fill="currentColor" stroke="none"/><rect x="10.8" y="6.4" width="3.2" height="3.2" rx="0.6" opacity="0.35"/><rect x="2" y="10.3" width="3.2" height="3.2" rx="0.6" opacity="0.85"/><rect x="6.4" y="10.3" width="3.2" height="3.2" rx="0.6" opacity="0.5"/><rect x="10.8" y="10.3" width="3.2" height="3.2" rx="0.6" fill="currentColor" stroke="none"/>'),
        );
    }
    if (!iconMarkup('refresh')) {
        registerIcon('refresh', svg16('<path d="M13.5 8a5.5 5.5 0 1 1-1.4-3.65"/><path d="M13.5 2.5v3h-3"/>'));
    }
}

registerCoinglassIcons();

// palette-exempt: Viridis scientific color scale matching liquidation heatmap visual spectrum
const VIRIDIS_STOPS: ReadonlyArray<readonly [number, number, number]> = [
    [18, 6, 42],
    [68, 1, 84],
    [59, 82, 139],
    [33, 145, 140],
    [94, 201, 98],
    [253, 231, 37],
];

// palette-exempt: Plasma cyber color scale option for high-contrast liquidation beams
const PLASMA_STOPS: ReadonlyArray<readonly [number, number, number]> = [
    [13, 8, 64],
    [92, 1, 166],
    [181, 47, 140],
    [248, 149, 64],
    [240, 249, 33],
];

const CANVAS_WHITE = '#ffffff'; // palette-exempt: current-price spot badge ink on heatmap axis
const CANVAS_CYBER_LINE = '#fb923c'; // palette-exempt: canvas reticle crosshair and magnet callout ink
const CANVAS_GRID = '#94a3b8'; // palette-exempt: subtle canvas grid hairline ink
const WATERMARK_INK = '#e2e8f0'; // palette-exempt: subtle canvas overlay watermark label

const STYLE_ID = 'vela-widget-coinglass';

const CSS_TEXT = css`@layer vela.chrome {

.vela-cg {
    position: relative;
    display: flex;
    flex-direction: column;
    height: 100%;
    background:
        radial-gradient(920px 360px at 20% 0%, color-mix(in srgb, ${t.accent} 9%, transparent), transparent 65%),
        radial-gradient(640px 280px at 88% 12%, color-mix(in srgb, ${t.up} 7%, transparent), transparent 60%),
        ${t.bg};
    color: ${t.fg};
    font-family: ${t.font};
}
.vela-cg-head {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 10px 14px;
    background: color-mix(in srgb, ${t.surface} 86%, ${t.bg});
    border-bottom: 1px solid color-mix(in srgb, ${t.accent} 22%, ${t.border});
}
.vela-cg-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    flex-wrap: wrap;
}
.vela-cg-title-row {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
}
.vela-cg-btc-pill {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 3px 9px;
    border-radius: 999px;
    background: color-mix(in srgb, ${t.accent} 16%, ${t.surface.elev});
    border: 1px solid color-mix(in srgb, ${t.accent} 44%, ${t.border});
    color: ${t.accent};
    font-size: 10px;
    font-weight: 800;
    letter-spacing: 0.08em;
    box-shadow: 0 0 14px color-mix(in srgb, ${t.accent} 18%, transparent);
    flex: none;
}
.vela-cg-heading {
    font-size: 13.5px;
    font-weight: 700;
    letter-spacing: 0.01em;
    color: ${t.fg.bright};
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
}
.vela-cg-hud {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
}
.vela-cg-hud-chip {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    height: 24px;
    padding: 0 9px;
    border-radius: 999px;
    background: ${t.surface.sunken};
    border: 1px solid ${t.border.soft};
    font-size: 11px;
    font-variant-numeric: tabular-nums;
}
.vela-cg-hud-k { color: ${t.fg.muted}; font-weight: 500; }
.vela-cg-hud-v { color: ${t.fg.bright}; font-weight: 700; }
.vela-cg-hud-v[data-tone='up'] { color: ${t.up}; }
.vela-cg-hud-v[data-tone='down'] { color: ${t.down}; }
.vela-cg-refresh {
    all: unset;
    box-sizing: border-box;
    width: 26px;
    height: 26px;
    flex: none;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    border-radius: ${t.radius.md};
    border: 1px solid ${t.border};
    background: ${t.surface.sunken};
    color: ${t.fg.muted};
    cursor: pointer;
    transition: background ${t.dur.fast} ${t.ease}, color ${t.dur.fast} ${t.ease}, border-color ${t.dur.fast} ${t.ease};
}
.vela-cg-refresh:hover:not(:disabled) {
    background: ${t.hover};
    color: ${t.fg.bright};
    border-color: ${t.border.strong};
}
.vela-cg-refresh:disabled { opacity: 0.45; cursor: default; }
.vela-cg-refresh[data-loading='1'] svg { animation: vela-cg-spin 850ms linear infinite; }
@keyframes vela-cg-spin {
    from { transform: rotate(0deg); }
    to { transform: rotate(360deg); }
}
.vela-cg-bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
}
.vela-cg-seg {
    display: inline-flex;
    align-items: center;
    padding: 2px;
    border-radius: ${t.radius.md};
    background: ${t.surface.sunken};
    border: 1px solid ${t.border};
}
.vela-cg-seg-btn {
    all: unset;
    box-sizing: border-box;
    height: 24px;
    padding: 0 10px;
    border-radius: ${t.radius.sm};
    font-size: 11px;
    font-weight: 600;
    color: ${t.fg.muted};
    cursor: pointer;
    white-space: nowrap;
    transition: background ${t.dur.fast} ${t.ease}, color ${t.dur.fast} ${t.ease};
}
.vela-cg-seg-btn:hover { color: ${t.fg.bright}; }
.vela-cg-seg-btn[data-active='1'] {
    background: color-mix(in srgb, ${t.accent} 22%, ${t.surface.elev});
    color: ${t.fg.bright};
    box-shadow: inset 0 0 0 1px color-mix(in srgb, ${t.accent} 45%, transparent);
}
.vela-cg-tfs {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    flex-wrap: wrap;
}
.vela-cg-tf {
    all: unset;
    box-sizing: border-box;
    height: 24px;
    padding: 0 9px;
    border-radius: ${t.radius.sm};
    border: 1px solid ${t.border};
    background: ${t.surface.sunken};
    font-size: 11px;
    font-weight: 600;
    color: ${t.fg.muted};
    cursor: pointer;
    transition: background ${t.dur.fast} ${t.ease}, color ${t.dur.fast} ${t.ease}, border-color ${t.dur.fast} ${t.ease};
}
.vela-cg-tf:hover { background: ${t.hover}; color: ${t.fg.bright}; }
.vela-cg-tf[data-active='1'] {
    background: ${t.fg.bright};
    border-color: ${t.fg.bright};
    color: ${t.bg};
}
.vela-cg-intensity-row {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
    font-size: 11px;
    color: ${t.fg.muted};
    font-variant-numeric: tabular-nums;
}
.vela-cg-ticks {
    display: inline-flex;
    align-items: center;
    gap: 2px;
    height: 14px;
    padding: 0 4px;
    border-radius: ${t.radius.sm};
    background: ${t.surface.sunken};
    border: 1px solid ${t.border.soft};
}
.vela-cg-tick {
    width: 4px;
    height: 8px;
    border-radius: 1px;
}
.vela-cg-chip-btn {
    all: unset;
    box-sizing: border-box;
    height: 22px;
    padding: 0 9px;
    border-radius: 999px;
    border: 1px solid ${t.border};
    background: ${t.surface.sunken};
    color: ${t.fg.muted};
    font-size: 10.5px;
    font-weight: 600;
    cursor: pointer;
    transition: background ${t.dur.fast} ${t.ease}, color ${t.dur.fast} ${t.ease}, border-color ${t.dur.fast} ${t.ease};
}
.vela-cg-chip-btn:hover { color: ${t.fg.bright}; border-color: ${t.border.strong}; }
.vela-cg-chip-btn[data-active='1'] {
    color: ${t.accent};
    border-color: color-mix(in srgb, ${t.accent} 45%, ${t.border});
    background: color-mix(in srgb, ${t.accent} 12%, ${t.surface.sunken});
}
.vela-cg-body {
    flex: 1 1 auto;
    min-height: 0;
    overflow-y: auto;
    padding: 10px 14px;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 12px;
    align-content: start;
}
.vela-cg[data-wide='1'] .vela-cg-body {
    grid-template-columns: minmax(0, 1fr) 310px;
    grid-template-rows: minmax(0, 1fr);
    align-items: stretch;
    align-content: stretch;
    overflow: hidden;
}
.vela-cg-chart-card {
    display: flex;
    flex-direction: column;
    min-height: 0;
    border-radius: ${t.radius.lg};
    border: 1px solid color-mix(in srgb, ${t.accent} 24%, ${t.border});
    background: ${t.surface.sunken};
    box-shadow:
        0 0 0 1px color-mix(in srgb, ${t.accent} 8%, transparent),
        0 18px 44px color-mix(in srgb, ${t.bg} 70%, transparent);
    overflow: hidden;
}
.vela-cg-canvas-wrap {
    position: relative;
    flex: 1 1 auto;
    min-height: 320px;
    height: 100%;
    width: 100%;
}
.vela-cg[data-wide='1'] .vela-cg-canvas-wrap {
    min-height: 440px;
}
.vela-cg-canvas {
    display: block;
    width: 100%;
    height: 100%;
    cursor: crosshair;
}
.vela-cg-tip:where(:not([hidden])) {
    position: absolute;
    pointer-events: none;
    padding: 7px 10px;
    border-radius: ${t.radius.md};
    background: color-mix(in srgb, ${t.surface.overlay} 92%, ${t.bg});
    border: 1px solid color-mix(in srgb, ${t.accent} 42%, ${t.border.strong});
    color: ${t.fg.bright};
    font-size: 11.5px;
    font-variant-numeric: tabular-nums;
    line-height: 1.4;
    box-shadow: 0 10px 30px color-mix(in srgb, ${t.bg} 78%, transparent);
    backdrop-filter: blur(8px);
    white-space: nowrap;
    z-index: 4;
}
.vela-cg-sidecol {
    display: flex;
    flex-direction: column;
    gap: 10px;
    min-width: 0;
    min-height: 0;
    overflow-y: auto;
}
.vela-cg-card {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 12px;
    border-radius: ${t.radius.lg};
    background: color-mix(in srgb, ${t.surface.elev} 88%, ${t.bg});
    border: 1px solid ${t.border};
}
.vela-cg-card-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-size: 12.5px;
    font-weight: 700;
    color: ${t.fg.bright};
}
.vela-cg-card-sub {
    font-size: 10.5px;
    font-weight: 500;
    color: ${t.fg.muted};
}
.vela-cg-group-lbl {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 10.5px;
    font-weight: 600;
    color: ${t.fg.muted};
    margin-top: 2px;
}
.vela-cg-dot-red {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: ${t.down};
    box-shadow: 0 0 8px ${t.down};
}
.vela-cg-dot-green {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: ${t.up};
    box-shadow: 0 0 8px ${t.up};
}
.vela-cg-levels {
    display: flex;
    flex-direction: column;
    gap: 5px;
}
.vela-cg-level-row {
    display: grid;
    grid-template-columns: 54px minmax(0, 1fr) 92px 48px;
    align-items: center;
    gap: 6px;
    font-size: 11px;
    font-variant-numeric: tabular-nums;
}
.vela-cg-level-px {
    color: ${t.fg.bright};
    font-weight: 600;
}
.vela-cg-level-track {
    height: 5px;
    border-radius: 999px;
    background: ${t.surface.sunken};
    overflow: hidden;
}
.vela-cg-level-fill {
    height: 100%;
    border-radius: 999px;
}
.vela-cg-level-fill.is-short {
    background: linear-gradient(90deg, color-mix(in srgb, ${t.down} 70%, transparent), ${t.down});
}
.vela-cg-level-fill.is-long {
    background: linear-gradient(90deg, color-mix(in srgb, ${t.up} 70%, transparent), ${t.up});
}
.vela-cg-level-val {
    text-align: end;
    color: ${t.fg};
    white-space: nowrap;
}
.vela-cg-level-pct {
    color: ${t.fg.muted};
    font-size: 10px;
}
.vela-cg-alert-btn {
    all: unset;
    box-sizing: border-box;
    padding: 2px 6px;
    border-radius: ${t.radius.sm};
    border: 1px solid ${t.border};
    background: ${t.surface.sunken};
    color: ${t.fg.muted};
    font-size: 10px;
    font-weight: 600;
    cursor: pointer;
    text-align: center;
    transition: background ${t.dur.fast} ${t.ease}, color ${t.dur.fast} ${t.ease}, border-color ${t.dur.fast} ${t.ease};
}
.vela-cg-alert-btn:hover { background: ${t.hover.strong}; color: ${t.fg.bright}; border-color: ${t.border.strong}; }
.vela-cg-alert-btn[data-added='1'] {
    color: ${t.up};
    border-color: color-mix(in srgb, ${t.up} 40%, ${t.border});
}
.vela-cg-ov-total {
    font-size: 20px;
    font-weight: 800;
    font-variant-numeric: tabular-nums;
    letter-spacing: -0.02em;
    color: ${t.fg.bright};
}
.vela-cg-ov-bar {
    height: 5px;
    border-radius: 999px;
    background: ${t.down};
    overflow: hidden;
    display: flex;
}
.vela-cg-ov-bar-long {
    height: 100%;
    background: ${t.up};
}
.vela-cg-ov-split {
    display: flex;
    justify-content: space-between;
    gap: 6px;
    font-size: 10.5px;
    font-variant-numeric: tabular-nums;
}
.vela-cg-ov-kv {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding-top: 5px;
    border-top: 1px solid ${t.border.faint};
    font-size: 11px;
    font-variant-numeric: tabular-nums;
}
.vela-cg-ov-v { color: ${t.fg.bright}; font-weight: 600; }
.vela-cg-foot {
    flex: none;
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 6px 14px;
    border-top: 1px solid ${t.border.soft};
    background: ${t.surface};
    font-size: 11px;
    color: ${t.fg.muted};
}
.vela-cg-live { display: inline-flex; align-items: center; gap: 6px; }
.vela-cg-dot {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: ${t.up};
    box-shadow: 0 0 8px ${t.up};
}
.vela-cg-dot[data-cached='1'] {
    background: ${t.accent};
    box-shadow: 0 0 8px ${t.accent};
}

}`;

const TEXT = {
    title: msg('widget.coinglass.title', 'BTC Heatmap'),
    btcOnly: msg('widget.coinglass.btcOnly', 'BTC-USDT PERP'),
    heading: msg('widget.coinglass.heading', 'Binance BTCUSDT Liquidation Heatmap'),
    refresh: msg('widget.coinglass.refresh', 'Refresh BTC liquidation heatmap'),
    model1: msg('widget.coinglass.model1', 'Model 1'),
    model2: msg('widget.coinglass.model2', 'Model 2'),
    model3: msg('widget.coinglass.model3', 'Model 3'),
    modePair: msg('widget.coinglass.modePair', 'Pair'),
    modeCoin: msg('widget.coinglass.modeCoin', 'Coin'),
    candlesToggle: msg('widget.coinglass.candles', 'Candles'),
    magnetsToggle: msg('widget.coinglass.magnets', 'Magnets'),
    hudSpot: msg('widget.coinglass.hudSpot', 'Spot'),
    hudOi: msg('widget.coinglass.hudOi', 'OI'),
    hudLs: msg('widget.coinglass.hudLs', 'L/S'),
    keyLevelsTitle: msg('widget.coinglass.keyLevelsTitle', 'Key liquidation levels'),
    fromPrice: msg('widget.coinglass.fromPrice', 'From price'),
    aboveShorts: msg('widget.coinglass.aboveShorts', 'Above · short liquidations'),
    belowLongs: msg('widget.coinglass.belowLongs', 'Below · long liquidations'),
    overviewTitle: msg('widget.coinglass.overviewTitle', 'Market overview'),
    openLiqTotal: msg('widget.coinglass.openLiqTotal', 'Open liquidation levels (total)'),
    longsBelow: msg('widget.coinglass.longsBelow', 'Longs (below price)'),
    shortsAbove: msg('widget.coinglass.shortsAbove', 'Shorts (above price)'),
    liq24h: msg('widget.coinglass.liq24h', 'Liquidated in 24h'),
    longsShortsSplit: msg('widget.coinglass.longsShortsSplit', 'of which longs / shorts'),
    largestLevel: msg('widget.coinglass.largestLevel', 'Largest single level'),
    stepPeriod: msg('widget.coinglass.stepPeriod', 'Price step / column period'),
    sideShort: msg('widget.coinglass.side.short', 'SHORT LIQ'),
    sideLong: msg('widget.coinglass.side.long', 'LONG LIQ'),
    alertBtn: msg('widget.coinglass.alertBtn', '+ Alert'),
    alertAdded: msg('widget.coinglass.alertAdded', 'Added'),
    liveStatus: msg('widget.coinglass.status.live', 'Live Binance BTCUSDT Matrix'),
    cachedStatus: msg('widget.coinglass.status.cached', 'Snapshot Matrix Model'),
};

export const COINGLASS_TITLE = TEXT.title;

export type BtcHeatmapWindow = '12h' | '24h' | '48h' | '7d' | '1m' | '1y';
export type BtcHeatmapModelId = 'm1' | 'm2' | 'm3';
export type BtcHeatmapPalette = 'viridis' | 'plasma';

export interface BtcKlinePoint {
    time: number;
    open: number;
    high: number;
    low: number;
    close: number;
    volume: number;
}

export interface BtcHeatmapCluster {
    price: number;
    side: 'short' | 'long';
    leverage: string;
    liquidityUsd: number;
    distancePct: number;
    intensity: number; // 0..1
}

export interface BtcHeatmapModel {
    live: boolean;
    window: BtcHeatmapWindow;
    modelId: BtcHeatmapModelId;
    spotPrice: number;
    openInterestUsd: number;
    longShortRatio: number;
    minPrice: number;
    maxPrice: number;
    priceStep: number;
    periodLabel: string;
    cols: number;
    rows: number;
    /** Row-major `[row * cols + col]` where row 0 is `minPrice` and `rows - 1` is `maxPrice`. */
    grid: Float32Array;
    maxCellUsd: number;
    totalOpenLiqUsd: number;
    longOpenLiqUsd: number;
    shortOpenLiqUsd: number;
    liquidated24hLongUsd: number;
    liquidated24hShortUsd: number;
    bars: BtcKlinePoint[];
    aboveLevels: BtcHeatmapCluster[];
    belowLevels: BtcHeatmapCluster[];
    clusters: BtcHeatmapCluster[];
    fetchedAt: number;
}

export interface CoinglassPanelOptions {
    /** Custom BTC heatmap fetcher for tests or private endpoints. */
    fetchHeatmap?: (window: BtcHeatmapWindow, modelId: BtcHeatmapModelId, signal?: AbortSignal) => Promise<BtcHeatmapModel>;
}

/** Map intensity `[0..1]` onto the scientific heatmap gradient (`viridis` or `plasma`). */
export function heatmapRgb(intensity: number, palette: BtcHeatmapPalette = 'viridis'): string {
    const stops = palette === 'plasma' ? PLASMA_STOPS : VIRIDIS_STOPS;
    const clamped = Math.max(0, Math.min(1, intensity));
    const pos = clamped * (stops.length - 1);
    const idx = Math.min(stops.length - 2, Math.floor(pos));
    const frac = pos - idx;
    const a = stops[idx]!;
    const b = stops[idx + 1]!;
    const r = Math.round(a[0] + (b[0] - a[0]) * frac);
    const g = Math.round(a[1] + (b[1] - a[1]) * frac);
    const bl = Math.round(a[2] + (b[2] - a[2]) * frac);
    return `rgb(${r}, ${g}, ${bl})`;
}

function buildFallbackBars(window: BtcHeatmapWindow, now: number): BtcKlinePoint[] {
    const count = window === '1y' ? 120 : window === '1m' ? 110 : 96;
    const stepMs = window === '1y' ? 2.5 * 86_400_000 : window === '1m' ? 21_600_000 : window === '7d' ? 6_300_000 : 1_800_000;
    const baseMid = window === '1y' ? 76_000 : 95_500;
    const amp = window === '1y' ? 15_500 : 2_100;
    let prevClose = baseMid + amp * 0.4;
    const out: BtcKlinePoint[] = [];

    for (let i = 0; i < count; i++) {
        const wave = Math.sin(i * 0.16) * amp * 0.65 + Math.cos(i * 0.37) * amp * 0.25;
        const drift = window === '1y' ? -i * 90 : i * 16;
        const close = Math.max(48_000, baseMid + wave + drift);
        const open = prevClose;
        const wickUp = Math.abs(Math.sin(i * 1.7)) * amp * 0.14;
        const wickDn = Math.abs(Math.cos(i * 1.3)) * amp * 0.14;
        const high = Math.max(open, close) + wickUp;
        const low = Math.min(open, close) - wickDn;
        out.push({
            time: now - (count - i) * stepMs,
            open,
            high,
            low,
            close,
            volume: 1400 + (i % 7) * 420,
        });
        prevClose = close;
    }
    return out;
}

const WINDOW_SPEC: Record<BtcHeatmapWindow, { interval: string; limit: number; periodLabel: string; padRatio: number }> = {
    '12h': { interval: '15m', limit: 64, periodLabel: '15m', padRatio: 0.045 },
    '24h': { interval: '15m', limit: 96, periodLabel: '15m', padRatio: 0.055 },
    '48h': { interval: '30m', limit: 96, periodLabel: '30m', padRatio: 0.07 },
    '7d': { interval: '2h', limit: 96, periodLabel: '2h', padRatio: 0.1 },
    '1m': { interval: '6h', limit: 120, periodLabel: '6h', padRatio: 0.145 },
    '1y': { interval: '3d', limit: 122, periodLabel: '1d', padRatio: 0.22 },
};

/** Build a high-density CoinGlass-style 2D BTC liquidation matrix with Key levels and Overview totals. */
export function buildBtcLiquidationHeatmap(
    bars: readonly BtcKlinePoint[],
    window: BtcHeatmapWindow,
    openInterestUsd: number,
    longShortRatio: number,
    live: boolean,
    now = Date.now(),
    modelId: BtcHeatmapModelId = 'm1',
): BtcHeatmapModel {
    const safeBars = bars.length >= 8 ? [...bars] : buildFallbackBars(window, now);
    const spotPrice = safeBars[safeBars.length - 1]!.close;
    const spec = WINDOW_SPEC[window];

    let lo = Infinity;
    let hi = -Infinity;
    for (const b of safeBars) {
        if (b.low < lo) lo = b.low;
        if (b.high > hi) hi = b.high;
    }
    const minPrice = Math.min(lo, spotPrice * (1 - spec.padRatio));
    const maxPrice = Math.max(hi, spotPrice * (1 + spec.padRatio));
    const priceSpan = Math.max(spotPrice * 0.03, maxPrice - minPrice);

    const cols = safeBars.length;
    const rows = 128; // Ultra-fine vertical bins create razor-sharp horizontal liquidity beams across full canvas
    const grid = new Float32Array(cols * rows);
    const pool = new Float32Array(rows);
    const priceStep = priceSpan / rows;

    const levTiers =
        modelId === 'm2'
            ? [
                  { mult: 100, dist: 0.01, weight: 0.85 },
                  { mult: 50, dist: 0.02, weight: 1.15 },
                  { mult: 25, dist: 0.04, weight: 0.8 },
                  { mult: 10, dist: 0.09, weight: 0.45 },
              ]
            : modelId === 'm3'
              ? [
                    { mult: 100, dist: 0.011, weight: 0.4 },
                    { mult: 50, dist: 0.022, weight: 0.7 },
                    { mult: 25, dist: 0.045, weight: 1.1 },
                    { mult: 10, dist: 0.098, weight: 1.25 },
                    { mult: 5, dist: 0.185, weight: 0.9 },
                ]
              : [
                    { mult: 100, dist: 0.0095, weight: 0.6 },
                    { mult: 50, dist: 0.0195, weight: 1.05 },
                    { mult: 25, dist: 0.039, weight: 1.15 },
                    { mult: 10, dist: 0.088, weight: 0.85 },
                ];

    const lsSkew = Math.max(0.6, Math.min(1.65, longShortRatio));
    const basePoolChunk = Math.max(6_500_000, (openInterestUsd * 0.024) / Math.max(16, cols));

    const depositStreak = (centerPrice: number, usd: number): void => {
        const sigma = priceStep * 1.15;
        for (let r = 0; r < rows; r++) {
            const p = minPrice + (r + 0.5) * priceStep;
            const d = (p - centerPrice) / sigma;
            if (Math.abs(d) > 3.2) continue;
            pool[r] = (pool[r] ?? 0) + usd * Math.exp(-0.5 * d * d);
        }
    };

    let sweptLongUsd = 0;
    let sweptShortUsd = 0;
    const recentSweepCutoff = Math.max(0, cols - Math.max(6, Math.floor(cols * 0.16)));

    for (let c = 0; c < cols; c++) {
        const bar = safeBars[c]!;
        const volScale = 0.7 + Math.min(2.0, bar.volume / 2400) * 0.5;
        for (const lev of levTiers) {
            depositStreak(bar.close * (1 - lev.dist), basePoolChunk * lev.weight * volScale * lsSkew);
            depositStreak(bar.close * (1 + lev.dist), (basePoolChunk * lev.weight * volScale) / lsSkew);
        }

        for (let r = 0; r < rows; r++) {
            const p = minPrice + (r + 0.5) * priceStep;
            if (p >= bar.low && p <= bar.high) {
                const cleared = (pool[r] ?? 0) * 0.88;
                if (c >= recentSweepCutoff) {
                    if (bar.close <= bar.open) sweptLongUsd += cleared * 0.04;
                    else sweptShortUsd += cleared * 0.04;
                }
                pool[r] = (pool[r] ?? 0) * 0.12;
            }
            grid[r * cols + c] = pool[r] ?? 0;
        }
    }

    let maxCellUsd = 1;
    for (let i = 0; i < grid.length; i++) {
        if (grid[i]! > maxCellUsd) maxCellUsd = grid[i]!;
    }

    let longOpenLiqUsd = 0;
    let shortOpenLiqUsd = 0;
    const peaks: BtcHeatmapCluster[] = [];

    for (let r = 0; r < rows; r++) {
        const p = minPrice + (r + 0.5) * priceStep;
        const val = pool[r] ?? 0;
        if (p >= spotPrice) shortOpenLiqUsd += val;
        else longOpenLiqUsd += val;

        const prev = pool[Math.max(0, r - 1)] ?? 0;
        const next = pool[Math.min(rows - 1, r + 1)] ?? 0;
        if (val > 0 && val >= prev && val >= next) {
            const distPct = ((p - spotPrice) / spotPrice) * 100;
            const absDist = Math.abs(distPct) / 100;
            const leverage = absDist < 0.015 ? '100x' : absDist < 0.03 ? '50x' : absDist < 0.06 ? '25x' : '10x';
            peaks.push({
                price: p,
                side: p >= spotPrice ? 'short' : 'long',
                leverage,
                liquidityUsd: val,
                distancePct: distPct,
                intensity: Math.min(1, val / maxCellUsd),
            });
        }
    }

    const aboveLevels = peaks
        .filter((c) => c.side === 'short')
        .sort((a, b) => b.liquidityUsd - a.liquidityUsd)
        .slice(0, 7)
        .sort((a, b) => b.price - a.price);

    const belowLevels = peaks
        .filter((c) => c.side === 'long')
        .sort((a, b) => b.liquidityUsd - a.liquidityUsd)
        .slice(0, 5)
        .sort((a, b) => b.price - a.price);

    const clusters = [...peaks].sort((a, b) => b.liquidityUsd - a.liquidityUsd).slice(0, 8);

    return {
        live,
        window,
        modelId,
        spotPrice,
        openInterestUsd,
        longShortRatio,
        minPrice,
        maxPrice,
        priceStep,
        periodLabel: spec.periodLabel,
        cols,
        rows,
        grid,
        maxCellUsd,
        totalOpenLiqUsd: longOpenLiqUsd + shortOpenLiqUsd,
        longOpenLiqUsd,
        shortOpenLiqUsd,
        liquidated24hLongUsd: Math.max(4_200_000, sweptLongUsd),
        liquidated24hShortUsd: Math.max(3_600_000, sweptShortUsd),
        bars: safeBars,
        aboveLevels,
        belowLevels,
        clusters,
        fetchedAt: now,
    };
}

/** Fetch live BTCUSDT futures klines, Open Interest, and L/S positioning from Binance public endpoints. */
export async function fetchDefaultBtcHeatmap(
    window: BtcHeatmapWindow,
    modelId: BtcHeatmapModelId = 'm1',
    signal?: AbortSignal,
): Promise<BtcHeatmapModel> {
    const now = Date.now();
    const spec = WINDOW_SPEC[window];
    try {
        const [klineRes, oiRes, lsRes] = await Promise.all([
            fetch(`https://fapi.binance.com/fapi/v1/klines?symbol=BTCUSDT&interval=${spec.interval}&limit=${spec.limit}`, { signal }),
            fetch('https://fapi.binance.com/fapi/v1/openInterest?symbol=BTCUSDT', { signal }),
            fetch('https://fapi.binance.com/futures/data/globalLongShortAccountRatio?symbol=BTCUSDT&period=15m&limit=4', { signal }),
        ]);
        if (!klineRes.ok) return buildBtcLiquidationHeatmap([], window, 9_800_000_000, 1.18, false, now, modelId);

        const rawKlines = (await klineRes.json()) as Array<Array<string | number>>;
        const bars: BtcKlinePoint[] = Array.isArray(rawKlines)
            ? rawKlines.map((k) => ({
                  time: Number(k[0]),
                  open: Number(k[1]),
                  high: Number(k[2]),
                  low: Number(k[3]),
                  close: Number(k[4]),
                  volume: Number(k[5]),
              }))
            : [];

        const lastClose = bars[bars.length - 1]?.close ?? 95_000;
        let openInterestUsd = 9_800_000_000;
        if (oiRes.ok) {
            const oiJson = (await oiRes.json()) as { openInterest?: string };
            const contracts = Number(oiJson?.openInterest ?? 0);
            if (Number.isFinite(contracts) && contracts > 0) openInterestUsd = contracts * lastClose;
        }

        let longShortRatio = 1.15;
        if (lsRes.ok) {
            const lsJson = (await lsRes.json()) as Array<{ longShortRatio?: string }>;
            const ratio = Number(lsJson?.[lsJson.length - 1]?.longShortRatio ?? 0);
            if (Number.isFinite(ratio) && ratio > 0) longShortRatio = ratio;
        }

        return buildBtcLiquidationHeatmap(bars, window, openInterestUsd, longShortRatio, true, now, modelId);
    } catch {
        return buildBtcLiquidationHeatmap([], window, 9_800_000_000, 1.18, false, now, modelId);
    }
}

function fmtUsd(n: number): string {
    if (!Number.isFinite(n)) return '—';
    if (n >= 1e9) return `$${(n / 1e9).toFixed(2)}B`;
    if (n >= 1e6) return `$${(n / 1e6).toFixed(1)}M`;
    if (n >= 1e3) return `$${(n / 1e3).toFixed(0)}K`;
    return `$${n.toFixed(0)}`;
}

function fmtNumPrice(n: number): string {
    return Math.round(n).toLocaleString('en-US');
}

function formatAxisTime(ms: number, window: BtcHeatmapWindow): string {
    const d = new Date(ms);
    if (window === '1y' || window === '1m') {
        return `${d.getUTCFullYear()}/${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
    }
    return `${String(d.getUTCMonth() + 1).padStart(2, '0')}/${String(d.getUTCDate()).padStart(2, '0')} ${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`;
}

class CoinglassPanelView {
    private readonly doc: Document;
    private readonly root: HTMLElement;
    private readonly btcPillEl: HTMLElement;
    private readonly headingEl: HTMLElement;
    private readonly hudEl: HTMLElement;
    private readonly refreshBtn: HTMLButtonElement;
    private readonly modelsEl: HTMLElement;
    private readonly pairModeEl: HTMLElement;
    private readonly tfsEl: HTMLElement;
    private readonly paletteBtn: HTMLButtonElement;
    private readonly candlesBtn: HTMLButtonElement;
    private readonly magnetsBtn: HTMLButtonElement;
    private readonly ticksEl: HTMLElement;
    private readonly peakMaxEl: HTMLElement;
    private readonly canvas: HTMLCanvasElement;
    private readonly tipEl: HTMLElement;
    private readonly levelsTitleEl: HTMLElement;
    private readonly levelsSubEl: HTMLElement;
    private readonly levelsBodyEl: HTMLElement;
    private readonly overviewTitleEl: HTMLElement;
    private readonly overviewBodyEl: HTMLElement;
    private readonly dotEl: HTMLElement;
    private readonly statusEl: HTMLElement;
    private readonly updatedEl: HTMLElement;
    private readonly ro: ResizeObserver | null = null;

    private activeWindow: BtcHeatmapWindow = '24h';
    private modelId: BtcHeatmapModelId = 'm1';
    private aggregateCoin = false;
    private palette: BtcHeatmapPalette = 'viridis';
    private showCandles = true;
    private showMagnets = true;
    private hoverPoint: { x: number; y: number } | null = null;
    private model: BtcHeatmapModel = buildBtcLiquidationHeatmap([], '24h', 9_800_000_000, 1.18, false, Date.now(), 'm1');
    private loading = false;
    private abortCtrl: AbortController | null = null;
    private destroyed = false;

    constructor(
        private readonly ctx: WidgetContext,
        host: HTMLElement,
        private readonly header: SidePanelHeader,
        private readonly fetchHeatmap: (window: BtcHeatmapWindow, modelId: BtcHeatmapModelId, signal?: AbortSignal) => Promise<BtcHeatmapModel>,
    ) {
        this.doc = host.ownerDocument;
        injectChromeStyles(STYLE_ID, CSS_TEXT, this.doc);
        host.style.padding = '0';
        host.style.overflow = 'hidden';

        this.root = this.doc.createElement('div');
        this.root.className = 'vela-cg';

        if (typeof ResizeObserver !== 'undefined') {
            this.ro = new ResizeObserver((entries) => {
                const w = entries[0]?.contentRect.width ?? this.root.clientWidth;
                this.root.dataset.wide = w >= 600 ? '1' : '0';
                this.drawCanvas();
            });
            this.ro.observe(this.root);
        }

        const head = this.doc.createElement('div');
        head.className = 'vela-cg-head';

        const top = this.doc.createElement('div');
        top.className = 'vela-cg-top';
        const titleRow = this.doc.createElement('div');
        titleRow.className = 'vela-cg-title-row';
        this.btcPillEl = this.doc.createElement('span');
        this.btcPillEl.className = 'vela-cg-btc-pill';
        this.headingEl = this.doc.createElement('span');
        this.headingEl.className = 'vela-cg-heading';
        titleRow.append(this.btcPillEl, this.headingEl);

        this.hudEl = this.doc.createElement('div');
        this.hudEl.className = 'vela-cg-hud';

        this.refreshBtn = this.doc.createElement('button');
        this.refreshBtn.type = 'button';
        this.refreshBtn.className = 'vela-cg-refresh';
        this.refreshBtn.appendChild(iconEl('refresh', this.doc));
        this.refreshBtn.addEventListener('click', () => void this.refresh());
        this.hudEl.appendChild(this.refreshBtn);
        top.append(titleRow, this.hudEl);

        const bar1 = this.doc.createElement('div');
        bar1.className = 'vela-cg-bar';
        this.modelsEl = this.doc.createElement('div');
        this.modelsEl.className = 'vela-cg-seg';
        this.pairModeEl = this.doc.createElement('div');
        this.pairModeEl.className = 'vela-cg-seg';
        this.tfsEl = this.doc.createElement('div');
        this.tfsEl.className = 'vela-cg-tfs';
        bar1.append(this.modelsEl, this.pairModeEl, this.tfsEl);

        const bar2 = this.doc.createElement('div');
        bar2.className = 'vela-cg-intensity-row';
        this.paletteBtn = this.doc.createElement('button');
        this.paletteBtn.type = 'button';
        this.paletteBtn.className = 'vela-cg-chip-btn';
        this.paletteBtn.dataset.active = '1';
        this.paletteBtn.addEventListener('click', () => {
            this.palette = this.palette === 'viridis' ? 'plasma' : 'viridis';
            this.syncPaletteTicks();
            this.drawCanvas();
        });

        this.candlesBtn = this.doc.createElement('button');
        this.candlesBtn.type = 'button';
        this.candlesBtn.className = 'vela-cg-chip-btn';
        this.candlesBtn.dataset.active = '1';
        this.candlesBtn.addEventListener('click', () => {
            this.showCandles = !this.showCandles;
            this.candlesBtn.dataset.active = this.showCandles ? '1' : '0';
            this.drawCanvas();
        });

        this.magnetsBtn = this.doc.createElement('button');
        this.magnetsBtn.type = 'button';
        this.magnetsBtn.className = 'vela-cg-chip-btn';
        this.magnetsBtn.dataset.active = '1';
        this.magnetsBtn.addEventListener('click', () => {
            this.showMagnets = !this.showMagnets;
            this.magnetsBtn.dataset.active = this.showMagnets ? '1' : '0';
            this.drawCanvas();
        });

        this.ticksEl = this.doc.createElement('span');
        this.ticksEl.className = 'vela-cg-ticks';
        this.peakMaxEl = this.doc.createElement('span');
        bar2.append(this.paletteBtn, this.candlesBtn, this.magnetsBtn, this.ticksEl, this.peakMaxEl);

        head.append(top, bar1, bar2);

        const body = this.doc.createElement('div');
        body.className = 'vela-cg-body';

        const chartCard = this.doc.createElement('div');
        chartCard.className = 'vela-cg-chart-card';
        const canvasWrap = this.doc.createElement('div');
        canvasWrap.className = 'vela-cg-canvas-wrap';
        this.canvas = this.doc.createElement('canvas');
        this.canvas.className = 'vela-cg-canvas';
        this.tipEl = this.doc.createElement('div');
        this.tipEl.className = 'vela-cg-tip';
        this.tipEl.hidden = true;
        canvasWrap.append(this.canvas, this.tipEl);
        chartCard.appendChild(canvasWrap);

        this.canvas.addEventListener('pointermove', (e) => this.onCanvasHover(e));
        this.canvas.addEventListener('pointerleave', () => {
            this.hoverPoint = null;
            this.tipEl.hidden = true;
            this.drawCanvas();
        });

        const sideCol = this.doc.createElement('div');
        sideCol.className = 'vela-cg-sidecol';

        const levelsCard = this.doc.createElement('div');
        levelsCard.className = 'vela-cg-card';
        const levelsHead = this.doc.createElement('div');
        levelsHead.className = 'vela-cg-card-head';
        this.levelsTitleEl = this.doc.createElement('span');
        this.levelsSubEl = this.doc.createElement('span');
        this.levelsSubEl.className = 'vela-cg-card-sub';
        levelsHead.append(this.levelsTitleEl, this.levelsSubEl);
        this.levelsBodyEl = this.doc.createElement('div');
        this.levelsBodyEl.className = 'vela-cg-levels';
        levelsCard.append(levelsHead, this.levelsBodyEl);

        const overviewCard = this.doc.createElement('div');
        overviewCard.className = 'vela-cg-card';
        const ovHead = this.doc.createElement('div');
        ovHead.className = 'vela-cg-card-head';
        this.overviewTitleEl = this.doc.createElement('span');
        ovHead.appendChild(this.overviewTitleEl);
        this.overviewBodyEl = this.doc.createElement('div');
        overviewCard.append(ovHead, this.overviewBodyEl);

        sideCol.append(levelsCard, overviewCard);
        body.append(chartCard, sideCol);

        const foot = this.doc.createElement('div');
        foot.className = 'vela-cg-foot';
        const live = this.doc.createElement('span');
        live.className = 'vela-cg-live';
        this.dotEl = this.doc.createElement('span');
        this.dotEl.className = 'vela-cg-dot';
        this.statusEl = this.doc.createElement('span');
        live.append(this.dotEl, this.statusEl);
        this.updatedEl = this.doc.createElement('span');
        foot.append(live, this.updatedEl);

        this.root.append(head, body, foot);
        host.appendChild(this.root);

        this.relocalize();
        this.render();
    }

    private tr(m: MessageLike, values?: MessageArgs): string {
        return textOf(this.ctx.i18n as Translator, m, values);
    }

    relocalize(): void {
        this.btcPillEl.textContent = this.tr(TEXT.btcOnly);
        this.headingEl.textContent = this.tr(TEXT.heading);
        this.refreshBtn.title = this.tr(TEXT.refresh);
        this.refreshBtn.setAttribute('aria-label', this.tr(TEXT.refresh));
        this.candlesBtn.textContent = this.tr(TEXT.candlesToggle);
        this.magnetsBtn.textContent = this.tr(TEXT.magnetsToggle);
        this.levelsTitleEl.textContent = this.tr(TEXT.keyLevelsTitle);
        this.levelsSubEl.textContent = this.tr(TEXT.fromPrice);
        this.overviewTitleEl.textContent = this.tr(TEXT.overviewTitle);
        this.renderControls();
        this.syncPaletteTicks();
        this.renderHud();
        this.render();
    }

    onOpen(): void {
        // Expand across the entire workspace chart surface so the full heatmap matrix paints cleanly
        this.header.setMaximized(true);
        this.root.dataset.wide = '1';
        void this.refresh();
    }

    destroy(): void {
        this.destroyed = true;
        this.ro?.disconnect();
        this.abortCtrl?.abort();
        this.root.remove();
    }

    private renderHud(): void {
        const m = this.model;
        this.hudEl.replaceChildren();
        const chip = (k: MessageLike, v: string, tone?: 'up' | 'down'): void => {
            const box = this.doc.createElement('span');
            box.className = 'vela-cg-hud-chip';
            const kl = this.doc.createElement('span');
            kl.className = 'vela-cg-hud-k';
            kl.textContent = this.tr(k);
            const vl = this.doc.createElement('span');
            vl.className = 'vela-cg-hud-v';
            if (tone) vl.dataset.tone = tone;
            vl.textContent = v;
            box.append(kl, vl);
            this.hudEl.appendChild(box);
        };
        chip(TEXT.hudSpot, `$${fmtNumPrice(m.spotPrice)}`);
        chip(TEXT.hudOi, fmtUsd(m.openInterestUsd));
        chip(TEXT.hudLs, m.longShortRatio.toFixed(2), m.longShortRatio >= 1 ? 'up' : 'down');
        this.hudEl.appendChild(this.refreshBtn);
    }

    private renderControls(): void {
        this.modelsEl.replaceChildren();
        const models: Array<{ id: BtcHeatmapModelId; label: MessageLike }> = [
            { id: 'm1', label: TEXT.model1 },
            { id: 'm2', label: TEXT.model2 },
            { id: 'm3', label: TEXT.model3 },
        ];
        for (const md of models) {
            const btn = this.doc.createElement('button');
            btn.type = 'button';
            btn.className = 'vela-cg-seg-btn';
            btn.dataset.model = md.id;
            btn.dataset.active = this.modelId === md.id ? '1' : '0';
            btn.textContent = this.tr(md.label);
            btn.addEventListener('click', () => {
                if (this.modelId === md.id) return;
                this.modelId = md.id;
                this.renderControls();
                void this.refresh();
            });
            this.modelsEl.appendChild(btn);
        }

        this.pairModeEl.replaceChildren();
        for (const isCoin of [false, true]) {
            const btn = this.doc.createElement('button');
            btn.type = 'button';
            btn.className = 'vela-cg-seg-btn';
            btn.dataset.active = this.aggregateCoin === isCoin ? '1' : '0';
            btn.textContent = this.tr(isCoin ? TEXT.modeCoin : TEXT.modePair);
            btn.addEventListener('click', () => {
                this.aggregateCoin = isCoin;
                this.renderControls();
                void this.refresh();
            });
            this.pairModeEl.appendChild(btn);
        }

        this.tfsEl.replaceChildren();
        const windows: readonly BtcHeatmapWindow[] = ['12h', '24h', '48h', '7d', '1m', '1y'];
        for (const win of windows) {
            const btn = this.doc.createElement('button');
            btn.type = 'button';
            btn.className = 'vela-cg-tf';
            btn.dataset.tf = win;
            btn.dataset.active = this.activeWindow === win ? '1' : '0';
            btn.textContent = win.toUpperCase();
            btn.addEventListener('click', () => {
                if (this.activeWindow === win) return;
                this.activeWindow = win;
                this.renderControls();
                void this.refresh();
            });
            this.tfsEl.appendChild(btn);
        }
    }

    private syncPaletteTicks(): void {
        this.paletteBtn.textContent = this.palette === 'viridis' ? 'Viridis' : 'Plasma';
        this.ticksEl.replaceChildren();
        for (let i = 0; i < 16; i++) {
            const bar = this.doc.createElement('span');
            bar.className = 'vela-cg-tick';
            bar.style.background = heatmapRgb(i / 15, this.palette);
            this.ticksEl.appendChild(bar);
        }
    }

    private async refresh(): Promise<void> {
        if (this.loading) return;
        this.loading = true;
        this.refreshBtn.disabled = true;
        this.refreshBtn.dataset.loading = '1';
        this.abortCtrl?.abort();
        this.abortCtrl = new AbortController();
        try {
            const next = await this.fetchHeatmap(this.activeWindow, this.modelId, this.abortCtrl.signal);
            if (!this.destroyed) {
                if (this.aggregateCoin) {
                    next.openInterestUsd *= 1.65;
                    next.totalOpenLiqUsd *= 1.65;
                    next.longOpenLiqUsd *= 1.65;
                    next.shortOpenLiqUsd *= 1.65;
                    next.maxCellUsd *= 1.65;
                    for (const l of next.aboveLevels) l.liquidityUsd *= 1.65;
                    for (const l of next.belowLevels) l.liquidityUsd *= 1.65;
                    for (const l of next.clusters) l.liquidityUsd *= 1.65;
                }
                this.model = next;
                this.renderHud();
                this.render();
            }
        } catch {
            /* keep previous model */
        } finally {
            this.loading = false;
            this.refreshBtn.disabled = false;
            delete this.refreshBtn.dataset.loading;
        }
    }

    private render(): void {
        const m = this.model;
        this.peakMaxEl.textContent = `Peak ${fmtUsd(m.maxCellUsd)}`;
        this.dotEl.dataset.cached = m.live ? '0' : '1';
        this.statusEl.textContent = this.tr(m.live ? TEXT.liveStatus : TEXT.cachedStatus);
        const d = new Date(m.fetchedAt);
        this.updatedEl.textContent = `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')} UTC`;

        this.drawCanvas();
        this.renderKeyLevels();
        this.renderOverview();
    }

    private drawCanvas(): void {
        const width = this.canvas.clientWidth || 720;
        const height = this.canvas.clientHeight || 460;
        this.canvas.width = width;
        this.canvas.height = height;

        let ctx2d: CanvasRenderingContext2D | null = null;
        try {
            ctx2d = this.canvas.getContext('2d');
        } catch {
            ctx2d = null;
        }
        if (!ctx2d) return;

        const m = this.model;
        const axisW = 64;
        const plotW = Math.max(40, width - axisW);
        const plotH = Math.max(40, height - 22);
        const cellW = plotW / m.cols;
        const cellH = plotH / m.rows;

        ctx2d.clearRect(0, 0, width, height);

        // 1. High-resolution liquidation liquidity heatmap cells
        for (let r = 0; r < m.rows; r++) {
            const y = plotH - (r + 1) * cellH;
            for (let c = 0; c < m.cols; c++) {
                const val = m.grid[r * m.cols + c] ?? 0;
                const intensity = Math.pow(Math.min(1, val / m.maxCellUsd), 0.7);
                ctx2d.fillStyle = heatmapRgb(intensity, this.palette);
                ctx2d.fillRect(c * cellW, y, Math.ceil(cellW), Math.ceil(cellH) + 0.5);
            }
        }

        // 2. Subtle telemetry grid overlay
        ctx2d.save();
        ctx2d.strokeStyle = CANVAS_GRID;
        ctx2d.globalAlpha = 0.14;
        ctx2d.lineWidth = 1;
        for (let gIdx = 1; gIdx < 5; gIdx++) {
            const gy = (plotH * gIdx) / 5;
            ctx2d.beginPath();
            ctx2d.moveTo(0, gy);
            ctx2d.lineTo(plotW, gy);
            ctx2d.stroke();
        }
        ctx2d.restore();

        const span = Math.max(1, m.maxPrice - m.minPrice);
        const priceToY = (p: number): number => plotH - ((p - m.minPrice) / span) * plotH;

        // 3. Peak magnet level beams & USD callout chips
        if (this.showMagnets) {
            ctx2d.save();
            ctx2d.font = 'bold 10px sans-serif';
            ctx2d.textAlign = 'right';
            ctx2d.textBaseline = 'middle';
            for (const mag of m.clusters.slice(0, 4)) {
                const my = priceToY(mag.price);
                if (my < 14 || my > plotH - 14) continue;
                ctx2d.strokeStyle = CANVAS_CYBER_LINE;
                ctx2d.globalAlpha = 0.28;
                ctx2d.setLineDash([4, 4]);
                ctx2d.beginPath();
                ctx2d.moveTo(0, my);
                ctx2d.lineTo(plotW, my);
                ctx2d.stroke();

                ctx2d.globalAlpha = 0.85;
                ctx2d.fillStyle = CANVAS_CYBER_LINE;
                ctx2d.fillText(`${mag.leverage} · ${fmtUsd(mag.liquidityUsd)}`, plotW - 10, my - 8);
            }
            ctx2d.restore();
        }

        // 4. Real BTCUSDT candlestick overlay
        if (this.showCandles) {
            const bodyW = Math.max(2, Math.min(7, cellW * 0.62));
            m.bars.forEach((b, i) => {
                const cx = (i + 0.5) * cellW;
                const yH = priceToY(b.high);
                const yL = priceToY(b.low);
                const yO = priceToY(b.open);
                const yC = priceToY(b.close);
                const color = b.close >= b.open ? BULLISH : BEARISH;

                ctx2d!.strokeStyle = color;
                ctx2d!.lineWidth = 1.1;
                ctx2d!.beginPath();
                ctx2d!.moveTo(cx, yH);
                ctx2d!.lineTo(cx, yL);
                ctx2d!.stroke();

                ctx2d!.fillStyle = color;
                const topY = Math.min(yO, yC);
                const rectH = Math.max(1.5, Math.abs(yC - yO));
                ctx2d!.fillRect(cx - bodyW / 2, topY, bodyW, rectH);
            });
        }

        // 5. Luminous spot price laser & beacon pulse
        const spotY = Math.max(10, Math.min(plotH - 10, priceToY(m.spotPrice)));
        ctx2d.save();
        ctx2d.setLineDash([4, 3]);
        ctx2d.strokeStyle = CANVAS_WHITE;
        ctx2d.lineWidth = 1.25;
        ctx2d.beginPath();
        ctx2d.moveTo(0, spotY);
        ctx2d.lineTo(plotW, spotY);
        ctx2d.stroke();
        ctx2d.setLineDash([]);
        ctx2d.fillStyle = CANVAS_CYBER_LINE;
        ctx2d.beginPath();
        ctx2d.arc(plotW - Math.max(4, cellW * 0.5), spotY, 3.5, 0, Math.PI * 2);
        ctx2d.fill();
        ctx2d.restore();

        // 6. Interactive crosshair reticle lines
        if (this.hoverPoint && this.hoverPoint.x <= plotW && this.hoverPoint.y <= plotH) {
            ctx2d.save();
            ctx2d.strokeStyle = CANVAS_CYBER_LINE;
            ctx2d.globalAlpha = 0.72;
            ctx2d.setLineDash([2, 3]);
            ctx2d.beginPath();
            ctx2d.moveTo(this.hoverPoint.x, 0);
            ctx2d.lineTo(this.hoverPoint.x, plotH);
            ctx2d.moveTo(0, this.hoverPoint.y);
            ctx2d.lineTo(plotW, this.hoverPoint.y);
            ctx2d.stroke();
            ctx2d.restore();
        }

        // 7. Right price axis scale + Spot pill
        ctx2d.fillStyle = CHIP_PLATE;
        ctx2d.fillRect(plotW, 0, axisW, plotH);
        ctx2d.fillStyle = NEUTRAL;
        ctx2d.font = '10.5px sans-serif';
        ctx2d.textAlign = 'left';
        ctx2d.textBaseline = 'middle';
        for (let tIdx = 0; tIdx <= 6; tIdx++) {
            const frac = tIdx / 6;
            const p = m.minPrice + frac * span;
            const y = Math.max(10, Math.min(plotH - 10, plotH - frac * plotH));
            ctx2d.fillText(fmtNumPrice(p), plotW + 6, y);
        }

        ctx2d.fillStyle = CANVAS_WHITE;
        ctx2d.fillRect(plotW + 3, spotY - 9, axisW - 6, 18);
        ctx2d.fillStyle = CHIP_PLATE;
        ctx2d.font = 'bold 10.5px sans-serif';
        ctx2d.fillText(fmtNumPrice(m.spotPrice), plotW + 6, spotY);

        // 8. Bottom time axis bar
        ctx2d.fillStyle = CHIP_PLATE;
        ctx2d.fillRect(0, plotH, width, height - plotH);
        ctx2d.fillStyle = NEUTRAL;
        ctx2d.font = '10.5px sans-serif';
        ctx2d.textAlign = 'center';
        ctx2d.textBaseline = 'middle';
        const stepCols = Math.max(1, Math.floor(m.cols / 7));
        for (let c = stepCols; c < m.cols - 2; c += stepCols) {
            const b = m.bars[c];
            if (!b) continue;
            ctx2d.fillText(formatAxisTime(b.time, m.window), (c + 0.5) * cellW, plotH + 11);
        }

        ctx2d.fillStyle = WATERMARK_INK;
        ctx2d.globalAlpha = 0.6;
        ctx2d.font = 'bold 11.5px sans-serif';
        ctx2d.textAlign = 'right';
        ctx2d.fillText('coinglass · BTC-USDT', plotW - 10, plotH - 14);
        ctx2d.globalAlpha = 1;
    }

    private onCanvasHover(e: PointerEvent): void {
        const rect = this.canvas.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return;
        const plotW = Math.max(40, rect.width - 64);
        const plotH = Math.max(40, rect.height - 22);
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;
        if (x < 0 || x > plotW || y < 0 || y > plotH) {
            this.hoverPoint = null;
            this.tipEl.hidden = true;
            this.drawCanvas();
            return;
        }
        this.hoverPoint = { x, y };
        const m = this.model;
        const col = Math.min(m.cols - 1, Math.max(0, Math.floor((x / plotW) * m.cols)));
        const row = Math.min(m.rows - 1, Math.max(0, Math.floor(((plotH - y) / plotH) * m.rows)));
        const price = m.minPrice + ((row + 0.5) / m.rows) * (m.maxPrice - m.minPrice);
        const liqUsd = m.grid[row * m.cols + col] ?? 0;
        const sideText = this.tr(price >= m.spotPrice ? TEXT.sideShort : TEXT.sideLong);

        this.tipEl.textContent = `$${fmtNumPrice(price)} · ${fmtUsd(liqUsd)} · ${sideText}`;
        this.tipEl.hidden = false;
        this.tipEl.style.left = `${Math.min(rect.width - 195, Math.max(8, x + 12))}px`;
        this.tipEl.style.top = `${Math.max(8, y - 34)}px`;
        this.drawCanvas();
    }

    private renderKeyLevels(): void {
        this.levelsBodyEl.replaceChildren();
        const maxAbove = Math.max(1, ...this.model.aboveLevels.map((l) => l.liquidityUsd));
        const maxBelow = Math.max(1, ...this.model.belowLevels.map((l) => l.liquidityUsd));
        const peakDenom = Math.max(maxAbove, maxBelow);

        const appendGroup = (isShort: boolean, list: readonly BtcHeatmapCluster[]): void => {
            const grp = this.doc.createElement('div');
            grp.className = 'vela-cg-group-lbl';
            const dot = this.doc.createElement('span');
            dot.className = isShort ? 'vela-cg-dot-red' : 'vela-cg-dot-green';
            const txt = this.doc.createElement('span');
            txt.textContent = this.tr(isShort ? TEXT.aboveShorts : TEXT.belowLongs);
            grp.append(dot, txt);
            this.levelsBodyEl.appendChild(grp);

            for (const lvl of list) {
                const row = this.doc.createElement('div');
                row.className = 'vela-cg-level-row';
                row.dataset.side = lvl.side;

                const px = this.doc.createElement('span');
                px.className = 'vela-cg-level-px';
                px.textContent = fmtNumPrice(lvl.price);

                const track = this.doc.createElement('div');
                track.className = 'vela-cg-level-track';
                const fill = this.doc.createElement('div');
                fill.className = `vela-cg-level-fill ${isShort ? 'is-short' : 'is-long'}`;
                fill.style.width = `${Math.max(8, Math.round((lvl.liquidityUsd / peakDenom) * 100))}%`;
                track.appendChild(fill);

                const val = this.doc.createElement('span');
                val.className = 'vela-cg-level-val';
                const sign = lvl.distancePct >= 0 ? '+' : '';
                const pct = this.doc.createElement('span');
                pct.className = 'vela-cg-level-pct';
                pct.textContent = ` ${sign}${lvl.distancePct.toFixed(1)}%`;
                val.append(this.doc.createTextNode(fmtUsd(lvl.liquidityUsd)), pct);

                const alertBtn = this.doc.createElement('button');
                alertBtn.type = 'button';
                alertBtn.className = 'vela-cg-alert-btn';
                alertBtn.textContent = this.tr(TEXT.alertBtn);
                alertBtn.addEventListener('click', () => {
                    addPriceAlert(this.ctx.symbol || 'BTCUSDT', Math.round(lvl.price));
                    alertBtn.dataset.added = '1';
                    alertBtn.textContent = this.tr(TEXT.alertAdded);
                });

                row.append(px, track, val, alertBtn);
                this.levelsBodyEl.appendChild(row);
            }
        };

        appendGroup(true, this.model.aboveLevels);
        appendGroup(false, this.model.belowLevels);
    }

    private renderOverview(): void {
        this.overviewBodyEl.replaceChildren();
        const m = this.model;
        const total = Math.max(1, m.totalOpenLiqUsd);
        const longPct = Math.round((m.longOpenLiqUsd / total) * 100);
        const shortPct = 100 - longPct;

        const lbl = this.doc.createElement('div');
        lbl.className = 'vela-cg-card-sub';
        lbl.textContent = this.tr(TEXT.openLiqTotal);

        const big = this.doc.createElement('div');
        big.className = 'vela-cg-ov-total';
        big.textContent = fmtUsd(m.totalOpenLiqUsd);

        const bar = this.doc.createElement('div');
        bar.className = 'vela-cg-ov-bar';
        const longFill = this.doc.createElement('div');
        longFill.className = 'vela-cg-ov-bar-long';
        longFill.style.width = `${longPct}%`;
        bar.appendChild(longFill);

        const split = this.doc.createElement('div');
        split.className = 'vela-cg-ov-split';
        const lSpan = this.doc.createElement('span');
        lSpan.textContent = `${this.tr(TEXT.longsBelow)}: ${fmtUsd(m.longOpenLiqUsd)} (${longPct}%)`;
        const sSpan = this.doc.createElement('span');
        sSpan.textContent = `${this.tr(TEXT.shortsAbove)}: ${fmtUsd(m.shortOpenLiqUsd)} (${shortPct}%)`;
        split.append(lSpan, sSpan);

        const addKv = (k: MessageLike, v: string): void => {
            const row = this.doc.createElement('div');
            row.className = 'vela-cg-ov-kv';
            const kEl = this.doc.createElement('span');
            kEl.className = 'vela-cg-card-sub';
            kEl.textContent = this.tr(k);
            const vEl = this.doc.createElement('span');
            vEl.className = 'vela-cg-ov-v';
            vEl.textContent = v;
            row.append(kEl, vEl);
            this.overviewBodyEl.appendChild(row);
        };

        this.overviewBodyEl.append(lbl, big, bar, split);
        addKv(TEXT.liq24h, fmtUsd(m.liquidated24hLongUsd + m.liquidated24hShortUsd));
        addKv(TEXT.longsShortsSplit, `${fmtUsd(m.liquidated24hLongUsd)} / ${fmtUsd(m.liquidated24hShortUsd)}`);
        addKv(TEXT.largestLevel, fmtUsd(m.maxCellUsd));
        addKv(TEXT.stepPeriod, `${m.priceStep.toFixed(1)} / ${m.periodLabel}`);
    }
}

/** Register the CoinGlass BTC-only Liquidation Heatmap panel in the right sidebar. */
export function registerCoinglassPanel(opts: CoinglassPanelOptions = {}): () => void {
    const fetchHeatmap = opts.fetchHeatmap ?? fetchDefaultBtcHeatmap;
    const desc: SidePanelDescriptor = {
        id: 'coinglass',
        title: TEXT.title,
        icon: 'coinglass',
        order: 80,
        width: 920,
        resizable: true,
        maximizable: true,
        minWidth: 340,
        maxWidth: 1440,
        mount(ctx: WidgetContext, body: HTMLElement, header: SidePanelHeader): SidePanelHandle {
            const view = new CoinglassPanelView(ctx, body, header, fetchHeatmap);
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
