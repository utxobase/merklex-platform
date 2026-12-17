// Borderless Medusa cube-dissolve loading & startup overlay: slices the transparent Medusa PNG
// into a seamless 6x6 mosaic of square cubes with no background box or border, animating an
// organic cube assembly/dissolve wave across the tiles without overlapping layers.
import { MEDUSA_LOGO_DATA_URI } from './medusaLogoData';

export interface MedusaOverlayHandle {
    destroy(): void;
}

export type MedusaAnimationKind = 'cube' | 'draw';

const STORAGE_PREFIX = 'vela-medusa-alt-v1:';
const objectChannels = new WeakMap<object, MedusaAnimationKind>();
const stringChannels = new Map<string, MedusaAnimationKind>();
const lastFlipAt = new Map<string, number>();

function readPersistedKind(channel: string): MedusaAnimationKind | undefined {
    try {
        if (typeof localStorage !== 'undefined' && typeof localStorage.getItem === 'function') {
            const raw = localStorage.getItem(`${STORAGE_PREFIX}${channel}`);
            if (raw === 'cube' || raw === 'draw') return raw;
            return undefined;
        }
    } catch {
        /* ignore restricted storage */
    }
    return stringChannels.get(channel);
}

function writePersistedKind(channel: string, kind: MedusaAnimationKind): void {
    stringChannels.set(channel, kind);
    try {
        if (typeof localStorage !== 'undefined' && typeof localStorage.setItem === 'function') {
            localStorage.setItem(`${STORAGE_PREFIX}${channel}`, kind);
        }
    } catch {
        /* ignore restricted storage */
    }
}

/**
 * Reset the current session's burst coalescing timestamps (used when simulating a browser page reload).
 */
export function resetMedusaSessionBurst(): void {
    lastFlipAt.clear();
}

/** Clear all stored string channel alternation state (used cleanly between unit tests). */
export function resetMedusaAnimationState(): void {
    stringChannels.clear();
    lastFlipAt.clear();
    try {
        if (typeof localStorage !== 'undefined' && typeof localStorage.getItem === 'function') {
            for (const ch of ['chart-frame', 'replay-loading', 'medusa-toolbar', 'medusa-corner']) {
                localStorage.removeItem?.(`${STORAGE_PREFIX}${ch}`);
            }
        }
    } catch {
        /* ignore restricted storage */
    }
}

/**
 * Return the next animation style (`'cube'` then `'draw'`, strictly alternating one by one)
 * for a given host/controller channel. String channels persist across page reloads via `localStorage`.
 */
export function nextMedusaAnimationKind(
    channel: object | string,
    opts?: { coalesceWindowMs?: number },
): MedusaAnimationKind {
    if (typeof channel === 'string') {
        const prev = readPersistedKind(channel);
        if (opts?.coalesceWindowMs && opts.coalesceWindowMs > 0 && prev) {
            const prevAt = lastFlipAt.get(channel);
            if (prevAt !== undefined && Date.now() - prevAt < opts.coalesceWindowMs) {
                return prev;
            }
        }
        const next: MedusaAnimationKind = prev === 'cube' ? 'draw' : 'cube';
        writePersistedKind(channel, next);
        lastFlipAt.set(channel, Date.now());
        return next;
    }
    const prev = objectChannels.get(channel);
    const next: MedusaAnimationKind = prev === 'cube' ? 'draw' : 'cube';
    objectChannels.set(channel, next);
    return next;
}

const GRID_SIZE = 6;
const STARTUP_DURATION_MS = 2600;
const EASTER_EGG_DURATION_MS = 6000;
const DRAW_DURATION_MS = 7600;
const LOOP_DRAW_DURATION_MS = 5600;
const REDUCED_DURATION_MS = 280;

const STARTUP_BADGE_SIZE = 'clamp(96px, min(17.5vw, 27vh), 196px)';
const LOADING_BADGE_SIZE = 'clamp(88px, min(15.5vw, 23vh), 172px)';
const DRAW_BADGE_SIZE = 'clamp(108px, min(21vw, 31vh), 220px)';

function animateIfSupported(
    animations: Animation[],
    target: Element | null,
    keyframes: Keyframe[],
    options: KeyframeAnimationOptions,
): void {
    if (!target || typeof (target as HTMLElement).animate !== 'function') return;
    animations.push((target as HTMLElement).animate(keyframes, options));
}

// Deterministic per-cube scatter vector in percentage of each tile so cube dissolve scales
// proportionally across mobile, iPad, and laptop displays without clipping small screens.
function cubeVector(row: number, col: number): { dxPct: number; dyPct: number; rot: number; jitter: number } {
    const idx = row * GRID_SIZE + col;
    const cx = col - (GRID_SIZE - 1) / 2;
    const cy = row - (GRID_SIZE - 1) / 2;
    const hash = ((idx * 37 + 13) % 11) - 5;
    const dxPct = Math.round(cx * 24 + hash * 5);
    const dyPct = Math.round(cy * 24 - 18 + (((idx * 29) % 7) - 3) * 4);
    const rot = ((idx % 2 === 0 ? 1 : -1) * (10 + ((idx * 7) % 14)));
    const jitter = ((idx * 17) % 5) * 18;
    return { dxPct, dyPct, rot, jitter };
}

function buildMedusaCubeGrid(doc: Document, sizeExpr: string): {
    badge: HTMLDivElement;
    cubes: Array<{ el: HTMLDivElement; row: number; col: number }>;
} {
    const badge = doc.createElement('div');
    badge.className = 'vela-medusa-badge';
    Object.assign(badge.style, {
        position: 'relative',
        width: sizeExpr,
        height: sizeExpr,
        background: 'transparent',
        border: 'none',
        boxShadow: 'none',
        display: 'grid',
        gridTemplateColumns: `repeat(${GRID_SIZE}, 1fr)`,
        gridTemplateRows: `repeat(${GRID_SIZE}, 1fr)`,
        gap: '0px',
        pointerEvents: 'none',
        overflow: 'visible',
        flexShrink: '0',
        filter: 'drop-shadow(0 8px 22px rgba(0, 0, 0, 0.62))', // palette-exempt: borderless silhouette separation
    });

    const cubes: Array<{ el: HTMLDivElement; row: number; col: number }> = [];
    const bgSize = `${GRID_SIZE * 100}% ${GRID_SIZE * 100}%`;

    for (let row = 0; row < GRID_SIZE; row += 1) {
        for (let col = 0; col < GRID_SIZE; col += 1) {
            const cube = doc.createElement('div');
            cube.className = 'vela-medusa-cube';
            const posX = ((col / (GRID_SIZE - 1)) * 100).toFixed(4);
            const posY = ((row / (GRID_SIZE - 1)) * 100).toFixed(4);
            Object.assign(cube.style, {
                width: '100%',
                height: '100%',
                backgroundImage: `url("${MEDUSA_LOGO_DATA_URI}")`,
                backgroundSize: bgSize,
                backgroundPosition: `${posX}% ${posY}%`,
                backgroundRepeat: 'no-repeat',
                pointerEvents: 'none',
                willChange: 'transform, opacity',
            });
            badge.appendChild(cube);
            cubes.push({ el: cube, row, col });
        }
    }

    return { badge, cubes };
}

/**
 * Play the large transparent Medusa startup animation when a chart mounts, alternating
 * cleanly between the cube-dissolve mosaic and the sequential drawing reveal.
 */
export function startMedusaStartupOverlay(
    host: HTMLElement,
    opts?: { channel?: object | string; kind?: MedusaAnimationKind; coalesceWindowMs?: number },
): MedusaOverlayHandle {
    const kind =
        opts?.kind ??
        (opts?.channel !== undefined
            ? nextMedusaAnimationKind(opts.channel, { coalesceWindowMs: opts.coalesceWindowMs })
            : 'cube');
    if (kind === 'draw') {
        return startMedusaDrawOverlay(host, { durationMs: 4200 });
    }
    const doc = host.ownerDocument;
    const reduced = doc.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches ?? false;
    const duration = reduced ? REDUCED_DURATION_MS : STARTUP_DURATION_MS;

    const root = doc.createElement('div');
    root.className = 'vela-medusa-startup';
    root.setAttribute('aria-hidden', 'true');
    Object.assign(root.style, {
        position: 'absolute',
        inset: '0',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        pointerEvents: 'none',
        zIndex: '6',
    });

    const { badge, cubes } = buildMedusaCubeGrid(doc, STARTUP_BADGE_SIZE);
    root.appendChild(badge);
    host.appendChild(root);

    const animations: Animation[] = [];
    if (reduced) {
        animateIfSupported(
            animations,
            badge,
            [
                { opacity: 0, offset: 0 },
                { opacity: 1, offset: 0.25 },
                { opacity: 1, offset: 0.72 },
                { opacity: 0, offset: 1 },
            ],
            { duration, easing: 'ease-out', fill: 'forwards' },
        );
    } else {
        const waveStepMs = 26;
        const dissolveSpanMs = duration - (GRID_SIZE - 1) * 2 * waveStepMs - 110;
        const cubeDuration = Math.max(1200, dissolveSpanMs);

        for (const { el, row, col } of cubes) {
            const { dxPct, dyPct, rot, jitter } = cubeVector(row, col);
            const delay = (row + col) * waveStepMs + Math.round(jitter * 0.45);
            animateIfSupported(
                animations,
                el,
                [
                    {
                        opacity: 0,
                        transform: `translate(${dxPct}%, ${dyPct + 36}%) scale(0.18) rotate(${rot}deg)`,
                        offset: 0,
                    },
                    {
                        opacity: 1,
                        transform: 'translate(0%, 0%) scale(1) rotate(0deg)',
                        offset: 0.24,
                    },
                    {
                        opacity: 1,
                        transform: 'translate(0%, 0%) scale(1) rotate(0deg)',
                        offset: 0.68,
                    },
                    {
                        opacity: 0,
                        transform: `translate(${Math.round(-dxPct * 0.9)}%, ${dyPct - 42}%) scale(0.12) rotate(${-rot}deg)`,
                        offset: 1,
                    },
                ],
                {
                    duration: cubeDuration,
                    delay,
                    easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
                    fill: 'both',
                },
            );
        }
    }

    let timer: ReturnType<typeof setTimeout> | null = setTimeout(() => {
        timer = null;
        for (const anim of animations) {
            try {
                anim.cancel();
            } catch {
                /* ignore partial animation stubs */
            }
        }
        root.remove();
    }, duration + 40);

    return {
        destroy(): void {
            if (timer !== null) {
                clearTimeout(timer);
                timer = null;
            }
            for (const anim of animations) {
                try {
                    anim.cancel();
                } catch {
                    /* ignore partial animation stubs */
                }
            }
            root.remove();
        },
    };
}

function mountMedusaCubeLoopContent(container: HTMLElement): () => void {
    const doc = container.ownerDocument;
    const reduced = doc.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches ?? false;
    const { badge, cubes } = buildMedusaCubeGrid(doc, LOADING_BADGE_SIZE);
    const animations: Animation[] = [];

    if (reduced) {
        animateIfSupported(
            animations,
            badge,
            [{ opacity: 0.65 }, { opacity: 1 }],
            { duration: 900, iterations: Infinity, direction: 'alternate', easing: 'ease-in-out' },
        );
    } else {
        for (const { el, row, col } of cubes) {
            const { dxPct, dyPct, rot, jitter } = cubeVector(row, col);
            const delay = -((row + col) * 95 + jitter);
            animateIfSupported(
                animations,
                el,
                [
                    {
                        opacity: 1,
                        transform: 'translate(0%, 0%) scale(1) rotate(0deg)',
                        offset: 0,
                    },
                    {
                        opacity: 1,
                        transform: 'translate(0%, 0%) scale(1) rotate(0deg)',
                        offset: 0.42,
                    },
                    {
                        opacity: 0.06,
                        transform: `translate(${Math.round(dxPct * 0.72)}%, ${Math.round(dyPct * 0.72)}%) scale(0.22) rotate(${rot}deg)`,
                        offset: 0.66,
                    },
                    {
                        opacity: 1,
                        transform: 'translate(0%, 0%) scale(1) rotate(0deg)',
                        offset: 0.90,
                    },
                    {
                        opacity: 1,
                        transform: 'translate(0%, 0%) scale(1) rotate(0deg)',
                        offset: 1,
                    },
                ],
                {
                    duration: 2400,
                    delay,
                    iterations: Infinity,
                    easing: 'cubic-bezier(0.32, 0.04, 0.22, 1)',
                },
            );
        }
    }

    container.appendChild(badge);
    return () => {
        for (const anim of animations) {
            try {
                anim.cancel();
            } catch {
                /* ignore partial animation stubs */
            }
        }
        badge.remove();
    };
}

function mountMedusaDrawLoopContent(container: HTMLElement): () => void {
    const doc = container.ownerDocument;
    const reduced = doc.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches ?? false;
    const seq = nextDrawMaskSeq++;
    const maskId = `vela-medusa-draw-mask-${seq}`;
    const blurId = `vela-medusa-draw-blur-${seq}`;

    const stage = doc.createElement('div');
    stage.className = 'vela-medusa-draw-stage';
    Object.assign(stage.style, {
        position: 'relative',
        width: LOADING_BADGE_SIZE,
        height: LOADING_BADGE_SIZE,
        background: 'transparent',
        border: 'none',
        boxShadow: 'none',
        pointerEvents: 'none',
        flexShrink: '0',
        filter: 'drop-shadow(0 8px 22px rgba(0, 0, 0, 0.62))', // palette-exempt: borderless silhouette separation
    });
    stage.innerHTML = buildMedusaImageDrawMarkup(maskId, blurId);

    const animations: Animation[] = [];
    if (reduced) {
        const fillEl = stage.querySelector('.vela-medusa-draw-fill') as HTMLElement | null;
        if (fillEl) fillEl.style.opacity = '1';
        animateIfSupported(
            animations,
            stage,
            [{ opacity: 0.65 }, { opacity: 1 }],
            { duration: 900, iterations: Infinity, direction: 'alternate', easing: 'ease-in-out' },
        );
    } else {
        const drawSpanTotalMs = 5240;
        const drawWindowFrac = 0.68;
        const clampOffset = (v: number): number => Math.min(0.99, Math.max(0.01, Number(v.toFixed(4))));

        for (const stroke of MEDUSA_DRAW_STROKES) {
            const startFrac = clampOffset((stroke.delayMs / drawSpanTotalMs) * drawWindowFrac);
            const endFrac = clampOffset(((stroke.delayMs + stroke.spanMs) / drawSpanTotalMs) * drawWindowFrac);
            const midFrac = clampOffset(startFrac + (endFrac - startFrac) * 0.22);
            const maskPath = stage.querySelector(`.vela-medusa-draw-maskpath-${stroke.id}`);
            const guidePath = stage.querySelector(`.vela-medusa-draw-trace-${stroke.id}`);

            animateIfSupported(
                animations,
                maskPath,
                [
                    { strokeDashoffset: '1000', offset: 0 },
                    { strokeDashoffset: '1000', offset: startFrac },
                    { strokeDashoffset: '0', offset: endFrac },
                    { strokeDashoffset: '0', offset: 0.97 },
                    { strokeDashoffset: '1000', offset: 1 },
                ],
                { duration: LOOP_DRAW_DURATION_MS, iterations: Infinity, easing: 'linear' },
            );

            animateIfSupported(
                animations,
                guidePath,
                [
                    { strokeDashoffset: '1000', opacity: '0', offset: 0 },
                    { strokeDashoffset: '1000', opacity: '0', offset: startFrac },
                    { strokeDashoffset: '780', opacity: '0.82', offset: midFrac },
                    { strokeDashoffset: '0', opacity: '0.45', offset: endFrac },
                    { strokeDashoffset: '0', opacity: '0', offset: clampOffset(endFrac + 0.04) },
                    { strokeDashoffset: '1000', opacity: '0', offset: 1 },
                ],
                { duration: LOOP_DRAW_DURATION_MS, iterations: Infinity, easing: 'linear' },
            );
        }

        animateIfSupported(
            animations,
            stage.querySelector('.vela-medusa-draw-fill'),
            [
                { opacity: '0', offset: 0 },
                { opacity: '0', offset: 0.65 },
                { opacity: '1', offset: 0.72 },
                { opacity: '1', offset: 0.97 },
                { opacity: '0', offset: 1 },
            ],
            { duration: LOOP_DRAW_DURATION_MS, iterations: Infinity, easing: 'linear' },
        );

        animateIfSupported(
            animations,
            stage,
            [
                { opacity: 0, offset: 0 },
                { opacity: 1, offset: 0.04 },
                { opacity: 1, offset: 0.87 },
                { opacity: 0, offset: 0.96 },
                { opacity: 0, offset: 1 },
            ],
            { duration: LOOP_DRAW_DURATION_MS, iterations: Infinity, easing: 'ease-in-out' },
        );
    }

    container.appendChild(stage);
    return () => {
        for (const anim of animations) {
            try {
                anim.cancel();
            } catch {
                /* ignore partial animation stubs */
            }
        }
        stage.remove();
    };
}

/**
 * Populate a `.vela-loading` or replay loading container with either the Medusa cube-dissolve
 * mosaic or the looping step-by-step Medusa drawing reveal, strictly alternating per call/channel.
 */
export function mountMedusaLoadingContent(
    container: HTMLElement,
    opts?: { channel?: object | string; kind?: MedusaAnimationKind; coalesceWindowMs?: number },
): () => void {
    const kind =
        opts?.kind ??
        nextMedusaAnimationKind(opts?.channel ?? container, { coalesceWindowMs: opts?.coalesceWindowMs });
    return kind === 'draw'
        ? mountMedusaDrawLoopContent(container)
        : mountMedusaCubeLoopContent(container);
}

/**
 * Show the Medusa cube-dissolve loading animation as a temporary overlay popup (default 6s)
 * when triggered via an easter-egg click, without blocking chart interaction.
 */
export function startMedusaLoadingPopup(
    host: HTMLElement,
    durationMs = EASTER_EGG_DURATION_MS,
    onDone?: () => void,
): MedusaOverlayHandle {
    const doc = host.ownerDocument;
    const reduced = doc.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches ?? false;
    const root = doc.createElement('div');
    root.className = 'vela-medusa-easter-egg';
    root.setAttribute('aria-hidden', 'true');
    Object.assign(root.style, {
        position: 'absolute',
        inset: '0',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        pointerEvents: 'none',
        zIndex: '20',
    });

    const disposeLoading = mountMedusaLoadingContent(root, { kind: 'cube' });
    host.appendChild(root);

    const envelope: Animation[] = [];
    animateIfSupported(
        envelope,
        root,
        reduced
            ? [
                { opacity: 0, offset: 0 },
                { opacity: 1, offset: 0.08 },
                { opacity: 1, offset: 0.9 },
                { opacity: 0, offset: 1 },
            ]
            : [
                { opacity: 0, transform: 'scale(0.86)', offset: 0 },
                { opacity: 1, transform: 'scale(1)', offset: 0.06 },
                { opacity: 1, transform: 'scale(1)', offset: 0.9 },
                { opacity: 0, transform: 'scale(0.92)', offset: 1 },
            ],
        { duration: durationMs, easing: 'ease-in-out', fill: 'forwards' },
    );

    let cleaned = false;
    const cleanup = () => {
        if (cleaned) return;
        cleaned = true;
        for (const anim of envelope) {
            try {
                anim.cancel();
            } catch {
                /* ignore partial animation stubs */
            }
        }
        disposeLoading();
        root.remove();
    };

    let timer: ReturnType<typeof setTimeout> | null = setTimeout(() => {
        timer = null;
        cleanup();
        onDone?.();
    }, durationMs);

    return {
        destroy(): void {
            if (timer !== null) {
                clearTimeout(timer);
                timer = null;
            }
            cleanup();
        },
    };
}

/**
 * Play one Medusa overlay animation per call, strictly alternating one by one between
 * cube-dissolve (`'cube'`) and progressive stroke-drawing (`'draw'`) on the given channel.
 */
export function startMedusaAlternatingOverlay(
    host: HTMLElement,
    opts?: { durationMs?: number; onDone?: () => void; channel?: object | string },
): MedusaOverlayHandle & { kind: MedusaAnimationKind } {
    const kind = nextMedusaAnimationKind(opts?.channel ?? host);
    const handle =
        kind === 'draw'
            ? startMedusaDrawOverlay(host, {
                  ...(opts?.durationMs !== undefined ? { durationMs: opts.durationMs } : {}),
                  ...(opts?.onDone ? { onDone: opts.onDone } : {}),
              })
            : startMedusaLoadingPopup(host, opts?.durationMs, opts?.onDone);
    return {
        kind,
        destroy(): void {
            handle.destroy();
        },
    };
}

export interface MedusaDrawOptions {
    durationMs?: number;
    onDone?: () => void;
}

interface DrawStrokeSpec {
    id: string;
    d: string;
    brushWidth: number;
    delayMs: number;
    spanMs: number;
}

let nextDrawMaskSeq = 1;

// Ordered anatomical brush paths mapped directly to `MEDUSA_LOGO_DATA_URI` (`[0..100]` viewBox),
// paced sequentially step-by-step: face profile -> neck drape -> hair waves & spiral -> six serpents.
const MEDUSA_DRAW_STROKES: readonly DrawStrokeSpec[] = [
    {
        id: 'profile',
        d: 'M63 44 C70 43 77 45 79 49 L83 55 C80 57 82 61 78 64 C75 67 70 67 66 67',
        brushWidth: 10,
        delayMs: 0,
        spanMs: 620,
    },
    {
        id: 'neck',
        d: 'M66 67 C67 74 71 84 74 93 C66 95 56 90 50 81 C47 75 49 69 56 62',
        brushWidth: 11,
        delayMs: 480,
        spanMs: 600,
    },
    {
        id: 'hair-upper',
        d: 'M68 45 C57 38 44 35 32 41 C25 45 27 54 34 54 C39 54 40 47 35 45',
        brushWidth: 11,
        delayMs: 960,
        spanMs: 640,
    },
    {
        id: 'hair-lower',
        d: 'M63 49 C53 49 45 55 38 64 C32 71 27 68 29 60 C33 53 45 52 54 57 C49 66 43 73 35 76',
        brushWidth: 12,
        delayMs: 1460,
        spanMs: 660,
    },
    {
        id: 'spiral-crown',
        d: 'M44 31 C36 29 34 19 40 14 C47 10 55 15 54 23 C52 29 44 30 42 24 C41 20 46 18 48 22',
        brushWidth: 10.5,
        delayMs: 1980,
        spanMs: 580,
    },
    {
        id: 'snake-top',
        d: 'M32 25 C29 14 33 4 44 4 C48 4 51 6 54 7',
        brushWidth: 10.5,
        delayMs: 2440,
        spanMs: 560,
    },
    {
        id: 'snake-mid-right',
        d: 'M55 29 C52 20 56 12 65 13 C69 14 71 16 74 17',
        brushWidth: 10.5,
        delayMs: 2880,
        spanMs: 560,
    },
    {
        id: 'snake-forehead-right',
        d: 'M74 44 C79 39 76 30 75 23 C76 16 84 15 90 19 L97 20',
        brushWidth: 10.5,
        delayMs: 3320,
        spanMs: 600,
    },
    {
        id: 'snake-upper-left',
        d: 'M26 42 C17 39 14 29 20 22 C25 18 30 20 27 24 L11 23',
        brushWidth: 10.5,
        delayMs: 3780,
        spanMs: 600,
    },
    {
        id: 'snake-lower-left',
        d: 'M24 48 C15 45 10 51 12 58 C14 62 17 65 17 70',
        brushWidth: 10,
        delayMs: 4240,
        spanMs: 540,
    },
    {
        id: 'snake-bottom',
        d: 'M32 64 C22 65 18 75 25 81 C31 85 36 85 41 87',
        brushWidth: 10.5,
        delayMs: 4660,
        spanMs: 580,
    },
];

function buildMedusaImageDrawMarkup(maskId: string, blurId: string): string {
    const maskPaths = MEDUSA_DRAW_STROKES.map(
        (s) =>
            `<path class="vela-medusa-draw-maskpath vela-medusa-draw-maskpath-${s.id}" ` +
            `d="${s.d}" fill="none" stroke="#ffffff" stroke-width="${s.brushWidth}" ` +
            `stroke-linecap="round" stroke-linejoin="round" pathLength="1000" ` +
            `stroke-dasharray="1000" stroke-dashoffset="1000"/>`,
    ).join('');

    const guideTraces = MEDUSA_DRAW_STROKES.map(
        (s) =>
            `<path class="vela-medusa-draw-trace vela-medusa-draw-trace-${s.id}" ` +
            `d="${s.d}" fill="none" stroke="rgba(255,255,255,0.88)" stroke-width="0.65" ` +
            `stroke-linecap="round" stroke-linejoin="round" pathLength="1000" ` +
            `stroke-dasharray="1000" stroke-dashoffset="1000" opacity="0"/>`,
    ).join('');

    return (
        `<svg class="vela-medusa-draw-svg" viewBox="0 0 100 100" aria-hidden="true" width="100%" height="100%" style="overflow:visible;display:block">` +
        `<defs>` +
        `<filter id="${blurId}" x="-15%" y="-15%" width="130%" height="130%">` +
        `<feGaussianBlur stdDeviation="0.9"/>` +
        `</filter>` +
        `<mask id="${maskId}" maskUnits="userSpaceOnUse" x="-10" y="-10" width="120" height="120">` +
        `<rect x="-10" y="-10" width="120" height="120" fill="#000000"/>` +
        `<g filter="url(#${blurId})">${maskPaths}</g>` +
        `<rect class="vela-medusa-draw-fill" x="-10" y="-10" width="120" height="120" fill="#ffffff" opacity="0"/>` +
        `</mask>` +
        `</defs>` +
        `<image class="vela-medusa-draw-image" href="${MEDUSA_LOGO_DATA_URI}" x="0" y="0" width="100" height="100" preserveAspectRatio="xMidYMid meet" mask="url(#${maskId})"/>` +
        `<g class="vela-medusa-draw-traces" style="pointer-events:none">${guideTraces}</g>` +
        `</svg>`
    );
}

/**
 * Play a smooth brush-stroke drawing animation revealing the sculpted Medusa PNG emblem
 * (`MEDUSA_LOGO_DATA_URI`) contour by contour, then fade out cleanly without blocking input.
 */
export function startMedusaDrawOverlay(
    host: HTMLElement,
    opts: MedusaDrawOptions = {},
): MedusaOverlayHandle {
    const doc = host.ownerDocument;
    const reduced = doc.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches ?? false;
    const duration = reduced ? REDUCED_DURATION_MS : Math.max(1200, opts.durationMs ?? DRAW_DURATION_MS);
    const scale = duration / DRAW_DURATION_MS;
    const seq = nextDrawMaskSeq++;
    const maskId = `vela-medusa-draw-mask-${seq}`;
    const blurId = `vela-medusa-draw-blur-${seq}`;

    const root = doc.createElement('div');
    root.className = 'vela-medusa-draw';
    root.setAttribute('aria-hidden', 'true');
    Object.assign(root.style, {
        position: 'absolute',
        inset: '0',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        pointerEvents: 'none',
        zIndex: '21',
    });

    const stage = doc.createElement('div');
    stage.className = 'vela-medusa-draw-stage';
    Object.assign(stage.style, {
        position: 'relative',
        width: DRAW_BADGE_SIZE,
        height: DRAW_BADGE_SIZE,
        background: 'transparent',
        border: 'none',
        boxShadow: 'none',
        pointerEvents: 'none',
        filter: 'drop-shadow(0 8px 24px rgba(0, 0, 0, 0.65))', // palette-exempt: borderless silhouette separation
    });
    stage.innerHTML = buildMedusaImageDrawMarkup(maskId, blurId);
    root.appendChild(stage);
    host.appendChild(root);

    const animations: Animation[] = [];
    if (reduced) {
        const fillEl = stage.querySelector('.vela-medusa-draw-fill') as HTMLElement | null;
        if (fillEl) fillEl.style.opacity = '1';
        animateIfSupported(
            animations,
            stage,
            [
                { opacity: 0, offset: 0 },
                { opacity: 1, offset: 0.25 },
                { opacity: 1, offset: 0.72 },
                { opacity: 0, offset: 1 },
            ],
            { duration, easing: 'ease-out', fill: 'forwards' },
        );
    } else {
        let maxStrokeEndMs = 0;
        for (const stroke of MEDUSA_DRAW_STROKES) {
            const delayMs = Math.round(stroke.delayMs * scale);
            const spanMs = Math.max(180, Math.round(stroke.spanMs * scale));
            maxStrokeEndMs = Math.max(maxStrokeEndMs, delayMs + spanMs);
            const maskPath = stage.querySelector(`.vela-medusa-draw-maskpath-${stroke.id}`);
            const guidePath = stage.querySelector(`.vela-medusa-draw-trace-${stroke.id}`);

            animateIfSupported(
                animations,
                maskPath,
                [
                    { strokeDashoffset: '1000', offset: 0 },
                    { strokeDashoffset: '0', offset: 1 },
                ],
                {
                    duration: spanMs,
                    delay: delayMs,
                    easing: 'cubic-bezier(0.32, 0.04, 0.2, 1)',
                    fill: 'both',
                },
            );

            animateIfSupported(
                animations,
                guidePath,
                [
                    { strokeDashoffset: '1000', opacity: '0', offset: 0 },
                    { strokeDashoffset: '860', opacity: '0.78', offset: 0.14 },
                    { strokeDashoffset: '0', opacity: '0.62', offset: 0.78 },
                    { strokeDashoffset: '0', opacity: '0', offset: 1 },
                ],
                {
                    duration: spanMs,
                    delay: delayMs,
                    easing: 'cubic-bezier(0.32, 0.04, 0.2, 1)',
                    fill: 'both',
                },
            );
        }

        const fillDelayMs = Math.max(Math.round(5050 * scale), maxStrokeEndMs - Math.round(180 * scale));
        const fillDurationMs = Math.max(220, Math.round(550 * scale));
        const drawDoneMs = Math.max(maxStrokeEndMs, fillDelayMs + fillDurationMs);
        const holdMs = Math.max(300, Math.round(1350 * scale));
        const fadeOutMs = Math.max(280, Math.round(650 * scale));
        const totalDuration = Math.max(duration, drawDoneMs + holdMs + fadeOutMs);
        const fadeStartOffset = Number(((drawDoneMs + holdMs) / totalDuration).toFixed(4));

        animateIfSupported(
            animations,
            stage.querySelector('.vela-medusa-draw-fill'),
            [
                { opacity: '0', offset: 0 },
                { opacity: '1', offset: 1 },
            ],
            {
                duration: fillDurationMs,
                delay: fillDelayMs,
                easing: 'ease-out',
                fill: 'both',
            },
        );

        animateIfSupported(
            animations,
            stage,
            [
                { opacity: 0, transform: 'scale(0.96)', offset: 0 },
                { opacity: 1, transform: 'scale(1)', offset: 0.04 },
                { opacity: 1, transform: 'scale(1)', offset: fadeStartOffset },
                { opacity: 0, transform: 'scale(1.03)', offset: 1 },
            ],
            { duration: totalDuration, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'forwards' },
        );

        let cleaned = false;
        const cancelAll = (): void => {
            if (cleaned) return;
            cleaned = true;
            for (const anim of animations) {
                try {
                    anim.cancel();
                } catch {
                    /* ignore partial animation stubs */
                }
            }
            root.remove();
        };

        let timer: ReturnType<typeof setTimeout> | null = setTimeout(() => {
            timer = null;
            cancelAll();
            opts.onDone?.();
        }, totalDuration + 40);

        return {
            destroy(): void {
                if (timer !== null) {
                    clearTimeout(timer);
                    timer = null;
                }
                cancelAll();
            },
        };
    }

    let cleaned = false;
    const cancelAll = (): void => {
        if (cleaned) return;
        cleaned = true;
        for (const anim of animations) {
            try {
                anim.cancel();
            } catch {
                /* ignore partial animation stubs */
            }
        }
        root.remove();
    };

    let timer: ReturnType<typeof setTimeout> | null = setTimeout(() => {
        timer = null;
        cancelAll();
        opts.onDone?.();
    }, duration + 40);

    return {
        destroy(): void {
            if (timer !== null) {
                clearTimeout(timer);
                timer = null;
            }
            cancelAll();
        },
    };
}
