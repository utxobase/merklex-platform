import type { VelaTheme } from '../../../core/options';
import type { LineStyle } from '../../../core/model/series';
import type { CoordinateSystem } from '../core/CoordinateSystem';
import type { SceneGraph } from '../core/SceneGraph';
import { timeTicks } from '../chrome/ticks';
import { PriceAxisTickSource } from '../chrome/priceAxisTicks';
import { displayZone, tzOffsetMs } from '../chrome/tz';
import { beginPlotFrame } from '../core/plotDirection';

function applyGridDash(ctx: CanvasRenderingContext2D, style: LineStyle): void {
    if (style === 'dashed') ctx.setLineDash([6, 4]);
    else if (style === 'dotted') ctx.setLineDash([2, 3]);
    else ctx.setLineDash([]);
}

function snapGridCoord(px: number, width: number): number {
    return Math.round(px) + (Math.round(width) % 2 === 1 ? 0.5 : 0);
}

/** Clip one time-band rectangle to its permitted horizontal paint interval. */
export function clipHighlightRect(x1: number, x2: number, left: number, right: number): { x: number; width: number } | null {
    const x = Math.max(left, x1);
    const end = Math.min(right, x2);
    return end > x ? { x, width: end - x } : null;
}

/**
 * The logical SLOT boundary a session-band edge lands on. Bars belong to a band by
 * their open time (`[from, to)` semantics), so an edge must sit BETWEEN the last bar
 * inside and the first bar outside — never through a candle body. `logical` is the
 * edge timestamp's fractional bar index: an exact bar open (integer) yields that bar's
 * own slot start; a timestamp between opens (a gap, or mid-bar) yields the boundary
 * before the next bar — which is the same pixel from either side, so adjacent bands
 * meet seamlessly across barless stretches like a maintenance halt.
 */
export function bandEdgeSlot(logical: number): number {
    return Math.ceil(logical) - 0.5;
}

/**
 * The backdrop layer (L-2): session highlights + the axis gridlines, on their own
 * canvas at the very BOTTOM of the canvas pile. The grid used to be painted inside the
 * data canvas, but SDK layer canvases can slot BELOW that canvas (an indicator
 * restacked behind the candles takes its layer canvas along) — and nothing may ever
 * paint under the grid. Keeping the grid on the bottom-most canvas makes that
 * invariant structural instead of hoping every layer stays above it. Repainted on
 * data frames only, from the same scene/coords the geometry backend reads.
 */
export class BackdropRenderer {
    private canvas: HTMLCanvasElement | null = null;
    private ctx: CanvasRenderingContext2D | null = null;

    /** `axisTicks` is shared with the chrome layer, so gridlines and price labels agree. */
    constructor(private readonly axisTicks = new PriceAxisTickSource()) {}

    mount(canvas: HTMLCanvasElement): void {
        this.canvas = canvas;
        this.ctx = canvas.getContext('2d');
    }

    destroy(): void {
        this.canvas = null;
        this.ctx = null;
    }

    /** Paint one frame: highlight bands first, gridlines on top (the order they had inside
     *  the data canvas). `gridAlpha` fades the gridlines as a reveal-under layer opens. */
    render(scene: SceneGraph, coords: CoordinateSystem, theme: VelaTheme, gridAlpha: number): void {
        const ctx = this.ctx;
        const canvas = this.canvas;
        if (!ctx || !canvas) return;

        const dpr = coords.dpr;
        beginPlotFrame(ctx, dpr);
        ctx.clearRect(0, 0, canvas.width / dpr, canvas.height / dpr);

        // Same gate as the geometry backend: no grid before data reaches the view.
        const n = coords.barCount;
        if (n === 0) return;
        const vr = coords.visibleLogicalRange();
        if (Math.min(n - 1, Math.ceil(vr.to)) < Math.max(0, Math.floor(vr.from))) return;

        this.drawHighlights(ctx, scene, coords);
        this.drawTerminalScopeUnderlay(ctx, coords, theme);
        this.drawGrid(ctx, scene, coords, theme, coords.width, gridAlpha);
        this.drawTerminalScopeFrame(ctx, coords, theme);
    }

    /** Terminal backdrop sheen / CRT scanlines painted directly inside the plot area. */
    private drawTerminalScopeUnderlay(ctx: CanvasRenderingContext2D, coords: CoordinateSystem, theme: VelaTheme): void {
        const mode = theme.terminalStyle;
        if (mode !== 'bloomberg' && mode !== 'retro') return;
        const w = coords.width;
        const h = coords.height;
        if (w <= 0 || h <= 0) return;

        if (mode === 'bloomberg') {
            if (typeof ctx.createLinearGradient === 'function') {
                const grad = ctx.createLinearGradient(0, 0, 0, h);
                grad.addColorStop(0, 'rgba(255, 158, 27, 0.04)');
                grad.addColorStop(0.35, 'rgba(255, 158, 27, 0.01)');
                grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
                ctx.fillStyle = grad;
                ctx.fillRect(0, 0, w, h);
            }
            return;
        }

        // Subtle CRT raster scanlines across the plot canvas in 1980s Retro mode.
        ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
        for (let y = 0; y < h; y += 4) {
            ctx.fillRect(0, y, w, 1);
        }
    }

    /** Hardware frame outline + top-left scope tag in Bloomberg / Retro terminal modes. */
    private drawTerminalScopeFrame(ctx: CanvasRenderingContext2D, coords: CoordinateSystem, theme: VelaTheme): void {
        const mode = theme.terminalStyle;
        if (mode !== 'bloomberg' && mode !== 'retro') return;
        const w = coords.width;
        const h = coords.height;
        if (w <= 0 || h <= 0) return;

        ctx.save();
        ctx.strokeStyle = theme.borderColor;
        ctx.lineWidth = 1;
        ctx.globalAlpha = mode === 'bloomberg' ? 0.55 : 0.72;
        ctx.beginPath();
        ctx.moveTo(0.5, h);
        ctx.lineTo(0.5, 0.5);
        ctx.lineTo(w, 0.5);
        ctx.stroke();

        ctx.fillStyle = theme.textColor;
        ctx.globalAlpha = 0.34;
        ctx.font = `600 10px ${theme.fontFamily}`;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillText(mode === 'bloomberg' ? 'GP // TERMINAL SCOPE' : 'CRT-84 // PHOSPHOR SCOPE', 8, 6);
        ctx.restore();
    }

    /** Renderer-owned session highlight bands: full-height (all panes), behind the grid.
     *  Session-zone washes paint first (edges snapped to bar-slot boundaries so a band
     *  never cuts a candle in two), host highlights on top (continuous time mapping —
     *  hosts may paint sub-bar spans). */
    private drawHighlights(ctx: CanvasRenderingContext2D, scene: SceneGraph, coords: CoordinateSystem): void {
        const sessions = scene.sessionHighlightBands();
        if (sessions.length > 0) {
            // Calendar windows may extend beyond loaded candles (the tracker fetches ahead
            // for live charts). Paint only the occupied bar slots: no wash before history,
            // and none in right-side whitespace beyond the current bar.
            const left = Math.max(0, coords.logicalToX(-0.5));
            const right = Math.min(coords.width, coords.logicalToX(coords.barCount - 0.5));
            this.drawHighlightSet(ctx, sessions, coords, left, right, true);
        }
        this.drawHighlightSet(ctx, scene.highlights, coords, 0, coords.width, false);
    }

    private drawHighlightSet(ctx: CanvasRenderingContext2D, bands: ReturnType<SceneGraph['sessionHighlightBands']>, coords: CoordinateSystem, left: number, right: number, snapToSlots: boolean): void {
        const edgeX = (ms: number): number => (snapToSlots ? coords.logicalToX(bandEdgeSlot(coords.timeToLogical(ms))) : coords.timeToX(ms));
        for (const band of bands) {
            const rect = clipHighlightRect(edgeX(band.from), edgeX(band.to), left, right);
            if (!rect) continue;
            ctx.fillStyle = band.color;
            ctx.fillRect(rect.x, 0, rect.width, coords.height);
        }
    }

    // ── grid ── vert/horz gate on `scene.showGrid` AND their own per-axis visibility
    // (style); each uses its own color. Pane separators are drawn on the chrome layer
    // (full-width, above the data) so series never overpaint them.
    private drawGrid(ctx: CanvasRenderingContext2D, scene: SceneGraph, coords: CoordinateSystem, theme: VelaTheme, dataW: number, gridAlpha: number): void {
        const panes = scene.orderedPanes();
        const { gridVert, gridHorz, canvas: canvasStyle } = scene.style;
        const terminal = theme.terminalStyle === 'bloomberg' || theme.terminalStyle === 'retro';
        const vertColor = gridVert.color ?? theme.gridColor;
        const horzColor = gridHorz.color ?? theme.gridColor;
        const lineW = canvasStyle.gridWidth;
        const opacity = terminal ? Math.max(gridAlpha * canvasStyle.gridOpacity, 0.78) : gridAlpha * canvasStyle.gridOpacity;
        ctx.lineWidth = lineW;
        if (scene.showGrid && gridVert.visible) {
            ctx.globalAlpha = opacity; // fade the grid out as a reveal-under style opens up
            ctx.strokeStyle = vertColor;
            applyGridDash(ctx, terminal ? 'dotted' : canvasStyle.gridVertStyle);
            const tr = coords.visibleTimeRange();
            const offset = tzOffsetMs((tr.from + tr.to) / 2, displayZone(scene.timezone, coords.barInterval));
            ctx.beginPath();
            for (const tick of timeTicks(tr.from, tr.to, 8, offset, undefined, coords.logicalToTime(0))) {
                const x = snapGridCoord(coords.timeToX(tick.time), lineW);
                if (x < 0 || x > dataW) continue;
                ctx.moveTo(x, 0);
                ctx.lineTo(x, coords.height);
            }
            ctx.stroke();
        }
        for (const pane of panes) {
            if (scene.showGrid && gridHorz.visible && !pane.collapsed) {
                ctx.globalAlpha = opacity; // fade horizontal gridlines so they don't show through fading candles
                ctx.strokeStyle = horzColor;
                applyGridDash(ctx, terminal ? 'dotted' : canvasStyle.gridHorzStyle);
                ctx.beginPath();
                for (const t of this.axisTicks.ticksFor(scene, pane, coords)) {
                    const y = snapGridCoord(coords.priceToY(t.price, pane.scale, pane.bounds), lineW);
                    if (y < pane.bounds.top || y > pane.bounds.top + pane.bounds.height) continue;
                    ctx.moveTo(0, y);
                    ctx.lineTo(dataW, y);
                }
                ctx.stroke();
            }
        }
        ctx.setLineDash([]);
        ctx.lineWidth = 1;
        ctx.globalAlpha = 1;
    }
}
