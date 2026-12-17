// Borderless Medusa cube-dissolve loading & startup overlay: slices the transparent Medusa PNG
// into a seamless 6x6 mosaic of square cubes with no background box or border, animating an
// organic cube assembly/dissolve wave across the tiles without overlapping layers.
import { MEDUSA_LOGO_DATA_URI } from './medusaLogoData';

export interface MedusaOverlayHandle {
    destroy(): void;
}

const GRID_SIZE = 6;
const STARTUP_DURATION_MS = 2600;
const EASTER_EGG_DURATION_MS = 6000;
const REDUCED_DURATION_MS = 280;

const STARTUP_BADGE_SIZE = 'clamp(96px, min(17.5vw, 27vh), 196px)';
const LOADING_BADGE_SIZE = 'clamp(88px, min(15.5vw, 23vh), 172px)';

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
 * Play the large transparent Medusa cube-dissolve startup animation when a chart mounts,
 * assembling from scattered cubes and dissolving back out cleanly without blocking input.
 */
export function startMedusaStartupOverlay(host: HTMLElement): MedusaOverlayHandle {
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

/**
 * Populate a `.vela-loading` overlay element with the large borderless Medusa cube-dissolve
 * wave while bars or market feeds load.
 */
export function mountMedusaLoadingContent(container: HTMLElement): () => void {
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

/**
 * Show the Medusa cube-dissolve loading animation as a temporary overlay popup (default 6s)
 * when triggered via the bottom-left logo easter egg, without blocking chart interaction.
 */
export function startMedusaLoadingPopup(
    host: HTMLElement,
    durationMs = EASTER_EGG_DURATION_MS,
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

    const disposeLoading = mountMedusaLoadingContent(root);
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

    const cleanup = () => {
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
