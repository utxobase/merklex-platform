import type { VelaTheme } from '../../../core/options';
import type { SceneGraph } from './SceneGraph';
import { type CandleStyle, effectiveCandlePaint, withAlpha } from './chartConfig';

// Bloomberg Terminal institutional chart palette (high-contrast black-backdrop inks).
export const BBG_UP = '#00e676'; // palette-exempt: Bloomberg institutional bullish green
export const BBG_DOWN = '#ff3b30'; // palette-exempt: Bloomberg institutional bearish red
export const BBG_AMBER = '#ff9e1b'; // palette-exempt: Bloomberg signature primary amber
export const BBG_GOLD = '#ffb000'; // palette-exempt: Bloomberg terminal readout gold
export const BBG_CYAN = '#00d2ff'; // palette-exempt: Bloomberg secondary telemetry cyan
export const BBG_WHITE = '#f0f4f8'; // palette-exempt: Bloomberg high-contrast crisp white
export const BBG_CORAL = '#ff7043'; // palette-exempt: Bloomberg secondary warm trace
export const BBG_ICE = '#4fc3f7'; // palette-exempt: Bloomberg cool telemetry blue
export const BBG_YELLOW = '#ffd54f'; // palette-exempt: Bloomberg tertiary gold accent

const BBG_SERIES_RING = [BBG_AMBER, BBG_CYAN, BBG_WHITE, BBG_GOLD, BBG_CORAL, BBG_ICE, BBG_YELLOW] as const;

interface ParsedRgba {
    r: number;
    g: number;
    b: number;
    a: number;
}

function parseCssRgba(color: string): ParsedRgba | null {
    const s = color.trim();
    if (s.startsWith('#')) {
        const hex = s.slice(1);
        if (hex.length === 3 || hex.length === 4) {
            const r = parseInt(hex[0]! + hex[0]!, 16);
            const g = parseInt(hex[1]! + hex[1]!, 16);
            const b = parseInt(hex[2]! + hex[2]!, 16);
            const a = hex.length === 4 ? parseInt(hex[3]! + hex[3]!, 16) / 255 : 1;
            return Number.isFinite(r + g + b + a) ? { r, g, b, a } : null;
        }
        if (hex.length === 6 || hex.length === 8) {
            const r = parseInt(hex.slice(0, 2), 16);
            const g = parseInt(hex.slice(2, 4), 16);
            const b = parseInt(hex.slice(4, 6), 16);
            const a = hex.length === 8 ? parseInt(hex.slice(6, 8), 16) / 255 : 1;
            return Number.isFinite(r + g + b + a) ? { r, g, b, a } : null;
        }
        return null;
    }
    const m = s.match(/^rgba?\(\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)(?:\s*,\s*(\d+(?:\.\d+)?))?\s*\)$/i);
    if (!m) return null;
    const r = Number(m[1]);
    const g = Number(m[2]);
    const b = Number(m[3]);
    const a = m[4] !== undefined ? Number(m[4]) : 1;
    return Number.isFinite(r + g + b + a) ? { r, g, b, a } : null;
}

/** Map any indicator plot / fill / histogram / bar color onto Bloomberg Terminal inks when active. */
export function resolveTerminalPlotColor(color: string, theme: VelaTheme, seriesSlot = 0): string {
    if (theme.terminalStyle !== 'bloomberg' || !color) return color;
    const rgba = parseCssRgba(color);
    if (!rgba) return BBG_SERIES_RING[Math.abs(seriesSlot) % BBG_SERIES_RING.length]!;
    if (rgba.a <= 0.001) return 'rgba(0,0,0,0)';

    const { r, g, b, a } = rgba;
    let base: string;
    if (g > r * 1.15 && g > b * 1.1 && g >= 90) {
        // Bullish / emerald-teal hues -> sharp institutional green
        base = BBG_UP;
    } else if (r > g * 1.25 && r > b * 1.15 && r >= 110) {
        // Bearish / crimson hues -> sharp institutional red
        base = BBG_DOWN;
    } else if (b > r * 1.25 && b >= 120) {
        // Indicator blues/azures -> primary Bloomberg amber on slot 0, cyan on alternating traces
        base = seriesSlot % 2 === 1 ? BBG_CYAN : BBG_AMBER;
    } else if (r >= 200 && g >= 130 && b <= 90) {
        // Orange / gold -> Bloomberg readout gold
        base = BBG_GOLD;
    } else if (Math.max(r, g, b) - Math.min(r, g, b) < 28) {
        // Neutral / grayscale -> crisp high-contrast white on light tones or muted amber
        base = r >= 140 ? BBG_WHITE : BBG_AMBER;
    } else {
        // Multi-plot purple / magenta / other hues -> cycle deterministically through high-contrast Bloomberg traces
        const idx = (Math.abs(seriesSlot) + ((r + g + b) % 3)) % BBG_SERIES_RING.length;
        base = BBG_SERIES_RING[idx]!;
    }
    return a < 0.999 ? withAlpha(base, a) : base;
}

export interface TerminalPriceColors {
    up: string;
    down: string;
    line: string;
    areaTop: string;
    areaBottom: string;
    baselineTopLine: string;
    baselineBottomLine: string;
    baselineTopFill: string;
    baselineBottomFill: string;
    columnsUp: string;
    columnsDown: string;
}

/** Resolve base chart series colors, enforcing Bloomberg Terminal institutional inks in `'bloomberg'` mode. */
export function resolveTerminalPriceColors(scene: SceneGraph, theme: VelaTheme): TerminalPriceColors {
    const st = scene.style;
    if (theme.terminalStyle === 'bloomberg') {
        return {
            up: BBG_UP,
            down: BBG_DOWN,
            line: BBG_AMBER,
            areaTop: withAlpha(BBG_AMBER, 0.3),
            areaBottom: 'rgba(0,0,0,0)',
            baselineTopLine: BBG_UP,
            baselineBottomLine: BBG_DOWN,
            baselineTopFill: withAlpha(BBG_UP, 0.16),
            baselineBottomFill: withAlpha(BBG_DOWN, 0.16),
            columnsUp: withAlpha(BBG_UP, 0.72),
            columnsDown: withAlpha(BBG_DOWN, 0.72),
        };
    }
    const lineColor = st.line.color ?? theme.upColor;
    const areaLine = st.area.lineColor ?? theme.upColor;
    return {
        up: st.bars.upColor ?? theme.upColor,
        down: st.bars.downColor ?? theme.downColor,
        line: lineColor,
        areaTop: st.area.topColor ?? areaLine,
        areaBottom: st.area.bottomColor ?? 'rgba(0,0,0,0)',
        baselineTopLine: st.baseline.topLineColor ?? theme.upColor,
        baselineBottomLine: st.baseline.bottomLineColor ?? theme.downColor,
        baselineTopFill: st.baseline.topFillColor ?? withAlpha(theme.upColor, 0.25),
        baselineBottomFill: st.baseline.bottomFillColor ?? withAlpha(theme.downColor, 0.25),
        columnsUp: st.columns.upColor ?? withAlpha(theme.upColor, 0.7),
        columnsDown: st.columns.downColor ?? withAlpha(theme.downColor, 0.7),
    };
}

/** Resolve candlestick / hollow cosmetics so Bloomberg mode adapts candles, wicks, and borders automatically. */
export function resolveTerminalCandlePaint(
    scene: SceneGraph,
    theme: VelaTheme,
    hollow: boolean,
): { up: string; down: string; candle: CandleStyle } {
    const base = hollow
        ? {
              up: scene.style.hollow.upColor ?? theme.upColor,
              down: scene.style.hollow.downColor ?? theme.downColor,
              candle: scene.style.hollow,
          }
        : effectiveCandlePaint(scene.style.candle, scene.candleOverride, theme.upColor, theme.downColor);

    if (theme.terminalStyle !== 'bloomberg') return base;
    return {
        up: BBG_UP,
        down: BBG_DOWN,
        candle: {
            ...base.candle,
            borderUpColor: base.candle.borderUpColor !== null ? BBG_UP : null,
            borderDownColor: base.candle.borderDownColor !== null ? BBG_DOWN : null,
            wickUpColor: base.candle.wickUpColor !== null ? BBG_UP : null,
            wickDownColor: base.candle.wickDownColor !== null ? BBG_DOWN : null,
        },
    };
}
