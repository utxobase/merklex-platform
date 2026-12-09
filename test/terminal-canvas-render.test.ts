// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { BackdropRenderer } from '../src/renderers/native/backdrop/BackdropRenderer';
import { ChromeRenderer } from '../src/renderers/native/chrome/ChromeRenderer';
import { CrosshairRenderer } from '../src/renderers/native/chrome/CrosshairRenderer';
import { Canvas2dBackend } from '../src/renderers/native/backend/Canvas2dBackend';
import { VolumeRenderer } from '../src/renderers/native/volume/VolumeRenderer';
import { VpvrRenderer } from '../src/renderers/native/vpvr/VpvrRenderer';
import { CoordinateSystem } from '../src/renderers/native/core/CoordinateSystem';
import { SceneGraph } from '../src/renderers/native/core/SceneGraph';
import { BLOOMBERG_THEME, DARK_THEME, RETRO_THEME } from '../src/core/theme';

interface RecordedCanvas {
    canvas: HTMLCanvasElement;
    fillRects: Array<{ rect: [number, number, number, number]; style: unknown; alpha: number }>;
    strokeRects: Array<{ rect: [number, number, number, number]; style: unknown; alpha: number }>;
    strokeLines: Array<{ from: [number, number]; to: [number, number]; style: unknown; lineWidth: number }>;
    roundRects: number;
    arcs: number;
    gradients: number;
    dashes: number[][];
    texts: Array<{ text: string; style: unknown }>;
    strokeStyles: unknown[];
    fillStyles: unknown[];
}

function createRecordingCanvas(width = 800, height = 400): RecordedCanvas {
    const fillRects: RecordedCanvas['fillRects'] = [];
    const strokeRects: RecordedCanvas['strokeRects'] = [];
    const strokeLines: RecordedCanvas['strokeLines'] = [];
    const dashes: number[][] = [];
    const texts: RecordedCanvas['texts'] = [];
    const strokeStyles: unknown[] = [];
    const fillStyles: unknown[] = [];
    let roundRects = 0;
    let arcs = 0;
    let gradients = 0;
    let pathLines: Array<{ from: [number, number]; to: [number, number] }> = [];
    let curPt: [number, number] = [0, 0];

    const fakeGradient = { addColorStop() {} };
    const ctx: Record<string, unknown> = {
        fillStyle: '#000',
        strokeStyle: '#000',
        lineWidth: 1,
        lineJoin: 'miter',
        lineCap: 'butt',
        globalAlpha: 1,
        font: '11px monospace',
        textBaseline: 'alphabetic',
        textAlign: 'left',
        save() {},
        restore() {},
        setTransform() {},
        clearRect() {},
        beginPath() {
            pathLines = [];
        },
        closePath() {},
        moveTo(x: number, y: number) {
            curPt = [x, y];
        },
        lineTo(x: number, y: number) {
            const next: [number, number] = [x, y];
            pathLines.push({ from: curPt, to: next });
            curPt = next;
        },
        rect() {},
        clip() {},
        stroke() {
            strokeStyles.push(ctx.strokeStyle);
            for (const seg of pathLines) {
                strokeLines.push({ ...seg, style: ctx.strokeStyle, lineWidth: Number(ctx.lineWidth) });
            }
        },
        fill() {
            fillStyles.push(ctx.fillStyle);
        },
        setLineDash(d: number[]) {
            dashes.push([...d]);
        },
        fillRect(x: number, y: number, w: number, h: number) {
            fillRects.push({ rect: [x, y, w, h], style: ctx.fillStyle, alpha: Number(ctx.globalAlpha) });
        },
        strokeRect(x: number, y: number, w: number, h: number) {
            strokeRects.push({ rect: [x, y, w, h], style: ctx.strokeStyle, alpha: Number(ctx.globalAlpha) });
        },
        roundRect() {
            roundRects += 1;
        },
        arc() {
            arcs += 1;
        },
        createLinearGradient() {
            gradients += 1;
            return fakeGradient;
        },
        measureText(s: string) {
            return { width: s.length * 7 };
        },
        fillText(s: string) {
            texts.push({ text: s, style: ctx.fillStyle });
        },
    };

    const canvas = {
        width,
        height,
        getContext: () => ctx,
    } as unknown as HTMLCanvasElement;

    return {
        canvas,
        fillRects,
        strokeRects,
        strokeLines,
        get roundRects() { return roundRects; },
        get arcs() { return arcs; },
        get gradients() { return gradients; },
        dashes,
        texts,
        strokeStyles,
        fillStyles,
    };
}

function createSampleScene(studyPane = false): { scene: SceneGraph; coords: CoordinateSystem } {
    const scene = new SceneGraph();
    const price = scene.ensurePane('price', 'price', 0, 3);
    price.bounds = { top: 0, height: studyPane ? 260 : 372 };
    price.scale = { min: 100, max: 200 };

    if (studyPane) {
        const rsi = scene.ensurePane('rsi', 'study', 1, 1);
        rsi.bounds = { top: 260, height: 112 };
        rsi.scale = { min: 0, max: 100 };
    }

    const bars = Array.from({ length: 30 }, (_, i) => ({
        time: 1_700_000_000_000 + i * 60_000,
        open: 120 + i,
        high: 125 + i,
        low: 118 + i,
        close: 122 + i,
        volume: 500 + i * 10,
    }));
    scene.bars = bars;
    scene.crosshair = { x: 320, y: 140 };

    const coords = new CoordinateSystem();
    coords.setSize(736, 372, 1);
    coords.setBars(bars.map((b) => b.time));
    coords.setViewport({ barSpacing: 12, rightOffset: 4 });
    return { scene, coords };
}

describe('Terminal canvas visual & animation rendering', () => {
    it('renders dotted amber grid, border rules, and GP // TERMINAL SCOPE header in Bloomberg mode', () => {
        const rec = createRecordingCanvas(800, 400);
        const { scene, coords } = createSampleScene();
        const backdrop = new BackdropRenderer();
        backdrop.mount(rec.canvas);
        backdrop.render(scene, coords, BLOOMBERG_THEME, 1);

        expect(rec.texts.some((t) => t.text === 'GP // TERMINAL SCOPE' && t.style === '#ffb000')).toBe(true);
        expect(rec.dashes.some((d) => d.length === 2 && d[0] === 2 && d[1] === 3)).toBe(true);
        // Hardware top/left frame rules in Bloomberg border amber (#ff9e1b)
        expect(rec.strokeStyles).toContain('#ff9e1b');
    });

    it('renders CRT horizontal scanlines and CRT-84 // PHOSPHOR SCOPE header in Retro mode', () => {
        const rec = createRecordingCanvas(800, 400);
        const { scene, coords } = createSampleScene();
        const backdrop = new BackdropRenderer();
        backdrop.mount(rec.canvas);
        backdrop.render(scene, coords, RETRO_THEME, 1);

        expect(rec.texts.some((t) => t.text === 'CRT-84 // PHOSPHOR SCOPE' && t.style === '#38ff6c')).toBe(true);
        // Horizontal CRT raster scanlines (width === chart data width, height === 1, stepped every 4px)
        const scanlines = rec.fillRects.filter((r) => r.style === 'rgba(0, 0, 0, 0.22)' && r.rect[2] === coords.width && r.rect[3] === 1);
        expect(scanlines.length).toBeGreaterThan(20);
    });

    it('renders square reticle & sharp unrounded crosshair chips in Bloomberg & Retro vs circular glow & rounded chips in Normal', () => {
        const { scene, coords } = createSampleScene();

        const normalRec = createRecordingCanvas(800, 400);
        const normalCross = new CrosshairRenderer();
        normalCross.mount(normalRec.canvas);
        normalCross.render(scene, coords, DARK_THEME);
        expect(normalRec.arcs).toBeGreaterThan(0);
        expect(normalRec.roundRects).toBeGreaterThan(0);

        const bbgRec = createRecordingCanvas(800, 400);
        const bbgCross = new CrosshairRenderer();
        bbgCross.mount(bbgRec.canvas);
        bbgCross.render(scene, coords, BLOOMBERG_THEME);
        expect(bbgRec.arcs).toBe(0);
        expect(bbgRec.roundRects).toBe(0);
        expect(bbgRec.strokeRects.some((r) => r.style === '#ff9e1b' && r.rect[2] === 10 && r.rect[3] === 10)).toBe(true);
        expect(bbgRec.fillRects.some((r) => r.style === '#ff9e1b')).toBe(true);

        const retroRec = createRecordingCanvas(800, 400);
        const retroCross = new CrosshairRenderer();
        retroCross.mount(retroRec.canvas);
        retroCross.render(scene, coords, RETRO_THEME);
        expect(retroRec.arcs).toBe(0);
        expect(retroRec.roundRects).toBe(0);
        expect(retroRec.strokeRects.some((r) => r.style === '#00e5ff' && r.rect[2] === 10 && r.rect[3] === 10)).toBe(true);
    });

    it('draws solid non-feathered pane divider, telemetry scan beam, and amber latest-price line in Bloomberg Chrome', () => {
        const { scene, coords } = createSampleScene(true);
        scene.terminalScanProgress = 0.5;

        const rec = createRecordingCanvas(800, 400);
        const chrome = new ChromeRenderer();
        chrome.mount(rec.canvas);
        chrome.render(scene, coords, BLOOMBERG_THEME);

        // No soft glow gradient separator used when terminalStyle is bloomberg; uses hard 3px fillRect + scan beam gradient
        const hardDivider = rec.fillRects.some((r) => r.style === '#ff9e1b' && r.rect[0] === 0 && r.rect[2] === 800 && r.rect[3] === 3);
        expect(hardDivider).toBe(true);
        // Active vertical 2px telemetry scan beam in #ff9e1b + trailing glow fill
        const beamX = Math.round(coords.width * 0.5);
        expect(rec.strokeLines.some((l) => l.style === '#ff9e1b' && l.lineWidth === 2 && l.from[0] === beamX && l.to[0] === beamX)).toBe(true);
        expect(rec.fillRects.some((r) => r.rect[0] === beamX - 48 && r.rect[2] === 48)).toBe(true);
        // Latest price dashed line highlighted in Bloomberg amber
        expect(rec.strokeStyles).toContain('#ff9e1b');
    });

    it('adapts candlesticks, indicators, fills, price lines, volume, and VPVR to Bloomberg palette without losing underlying colors', () => {
        const { scene, coords } = createSampleScene();
        // Force persisted non-Bloomberg candle & hollow cosmetics plus custom indicator colors
        scene.style.candle = {
            ...scene.style.candle,
            wickUpColor: '#26a69a',
            wickDownColor: '#ef5350',
            borderUpColor: '#26a69a',
            borderDownColor: '#ef5350',
        };
        scene.style.hollow = {
            ...scene.style.hollow,
            upColor: '#26a69a',
            downColor: '#ef5350',
        };
        const points = scene.bars.map((b) => ({ time: b.time, value: b.close }));
        scene.indicators.set('ema', {
            id: 'ema',
            title: 'EMA',
            overlay: true,
            paneHint: 'price',
            inputs: [],
            inputValues: {},
            paneId: 'price',
            series: [
                { id: 'ema0', title: 'EMA 1', paneId: 'price', kind: 'line', points, style: { color: '#2962ff', width: 2, lineStyle: 'solid' } },
                { id: 'ema1', title: 'EMA 2', paneId: 'price', kind: 'line', points, style: { color: '#2196f3', width: 1, lineStyle: 'solid' } },
                { id: 'hist', title: 'Hist', paneId: 'price', kind: 'histogram', points, style: { color: '#26a69a', width: 1, lineStyle: 'solid', base: 100 } },
            ],
            fills: [{ id: 'f1', paneId: 'price', fromSeriesId: 'ema0', toSeriesId: 'ema1', color: 'rgba(41, 98, 255, 0.25)' }],
            backgrounds: [],
            priceLines: [{ id: 'pl1', paneId: 'price', price: 130, color: '#2962ff', width: 1, lineStyle: 'dashed' }],
            labels: [],
            lines: [],
            boxes: [],
            tables: [],
            linefills: [],
        });

        const bbgRec = createRecordingCanvas(800, 400);
        const backend = new Canvas2dBackend();
        backend.mount(bbgRec.canvas);
        backend.render(scene, coords, BLOOMBERG_THEME);

        // Candlesticks shifted to #00e676 / #ff3b30 despite '#26a69a' / '#ef5350' saved style
        expect(bbgRec.fillRects.some((r) => r.style === '#00e676')).toBe(true);
        // Primary blue indicator + hline adapted to Bloomberg amber (#ff9e1b) & secondary blue to cyan (#00d2ff)
        expect(bbgRec.strokeStyles).toContain('#ff9e1b');
        expect(bbgRec.strokeStyles).toContain('#00d2ff');
        // Fill adapted to translucent Bloomberg amber
        expect(bbgRec.fillStyles).toContain('rgba(255,158,27,0.25)');

        // Also verify Hollow candle style inherits Bloomberg #00e676 / #ff3b30 despite custom #26a69a / #ef5350
        scene.priceStyle = 'hollow';
        const hollowBbg = createRecordingCanvas(800, 400);
        backend.mount(hollowBbg.canvas);
        backend.render(scene, coords, BLOOMBERG_THEME);
        expect(hollowBbg.strokeRects.some((r) => r.style === '#00e676') || hollowBbg.fillRects.some((r) => r.style === '#ff3b30')).toBe(true);

        // Switching back to Normal restores original indicator & candle colors untouched
        const normRec = createRecordingCanvas(800, 400);
        backend.mount(normRec.canvas);
        backend.render(scene, coords, DARK_THEME);
        expect(normRec.strokeRects.some((r) => r.style === '#26a69a') || normRec.fillRects.some((r) => r.style === '#26a69a')).toBe(true);
        expect(normRec.strokeStyles).toContain('#2962ff');
        expect(normRec.fillStyles).toContain('rgba(41, 98, 255, 0.25)');

        // Volume & VPVR native layers also shift to institutional #00e676 in Bloomberg mode
        const volRec = createRecordingCanvas(800, 400);
        const vol = new VolumeRenderer();
        vol.mount(volRec.canvas);
        vol.render({
            bars: scene.bars,
            data: { heightFrac: 0.2, upColor: '#26a69a', downColor: '#ef5350' },
            visible: true,
            coords,
            bounds: { top: 0, height: 372 },
            fillPane: false,
            theme: BLOOMBERG_THEME,
        });
        expect(volRec.fillRects.some((r) => r.style === '#00e676')).toBe(true);

        const vpvrRec = createRecordingCanvas(800, 400);
        const vpvr = new VpvrRenderer();
        vpvr.mount(vpvrRec.canvas);
        vpvr.render({
            bars: scene.bars,
            data: { rows: 12, widthFrac: 0.3, valueAreaFrac: 0.7, upColor: '#26a69a', downColor: '#ef5350', showPoc: true },
            visible: true,
            coords,
            scale: { min: 100, max: 200 },
            bounds: { top: 0, height: 372 },
            theme: BLOOMBERG_THEME,
        });
        expect(vpvrRec.fillRects.some((r) => r.style === '#00e676')).toBe(true);
    });
});
