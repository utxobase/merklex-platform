// Genuine Bodymovin/Lottie v5 JSON particle definitions + zero-dependency Canvas2D
// keyframe player for the landing hero's deep-space galaxy backdrop and dragon-red
// ember/spark particle field.

export interface LottieBezierHandle {
    readonly x: readonly number[];
    readonly y: readonly number[];
}

export interface LottieKeyframe {
    readonly t: number;
    readonly s: readonly number[];
    readonly i?: LottieBezierHandle;
    readonly o?: LottieBezierHandle;
}

export interface LottieAnimatedProp {
    readonly a: 0 | 1;
    readonly k: number | readonly number[] | readonly LottieKeyframe[];
}

export interface LottieShapeElement {
    readonly ty: 'el' | 'sr' | 'fl';
    readonly nm?: string;
    readonly p?: { readonly a: 0; readonly k: readonly [number, number] };
    readonly s?: { readonly a: 0; readonly k: readonly [number, number] };
    readonly pt?: { readonly a: 0; readonly k: number };
    readonly ir?: { readonly a: 0; readonly k: number };
    readonly or?: { readonly a: 0; readonly k: number };
    readonly c?: { readonly a: 0; readonly k: readonly [number, number, number, number] };
    readonly o?: { readonly a: 0; readonly k: number };
}

export type LottieParticleRole = 'galaxy-star' | 'galaxy-nebula' | 'dragon-ember' | 'dragon-spark';

export interface LottieParticleLayer {
    readonly ty: 4;
    readonly nm: string;
    readonly ip: number;
    readonly op: number;
    readonly ks: {
        readonly p: LottieAnimatedProp;
        readonly s: LottieAnimatedProp;
        readonly r: LottieAnimatedProp;
        readonly o: LottieAnimatedProp;
    };
    readonly shapes: readonly LottieShapeElement[];
    readonly meta: {
        readonly role: LottieParticleRole;
        readonly depth: number;
        readonly glowRadius: number;
    };
}

export interface LottieParticleAnimationData {
    readonly v: string;
    readonly fr: number;
    readonly ip: number;
    readonly op: number;
    readonly w: number;
    readonly h: number;
    readonly nm: string;
    readonly layers: readonly LottieParticleLayer[];
}

export interface LottieParticlePlayerOptions {
    /** Playback speed multiplier (`1` = 60fps reference, lower for reduced motion). */
    readonly speed?: number;
    /** Maximum parallax offset in CSS pixels from center to viewport edge. */
    readonly parallaxPx?: number;
}

export interface LottieParticlePlayer {
    readonly canvas: HTMLCanvasElement;
    getData(): LottieParticleAnimationData;
    setPointer(nx: number | null, ny: number | null): void;
    triggerBurst(nx: number, ny: number, count?: number): void;
    resize(width: number, height: number, dpr: number): void;
    step(dt: number): void;
    destroy(): void;
}

interface BurstEmber {
    x: number;
    y: number;
    vx: number;
    vy: number;
    age: number;
    life: number;
    size: number;
    color: string;
    spark: boolean;
}

const LOTTIE_W = 1440;
const LOTTIE_H = 900;
const LOTTIE_FPS = 60;
const LOOP_FRAMES = 720; // 12-second seamless cycle

const EASE_IN_OUT_O: LottieBezierHandle = { x: [0.42, 0.42], y: [0, 0] };
const EASE_IN_OUT_I: LottieBezierHandle = { x: [0.58, 0.58], y: [1, 1] };

// Dragon-red normalized RGBA stops (0..1) per Lottie fill (`fl`) specification
const DRAGON_RED_COLORS: ReadonlyArray<readonly [number, number, number, number]> = [
    [0.937, 0.094, 0.137, 1], // #ef1823 — vivid dragon crimson
    [0.851, 0.016, 0.161, 1], // #d90429 — deep dragon scarlet
    [1.0, 0.24, 0.19, 1], // #ff3d30 — molten ember highlight
    [0.72, 0.04, 0.11, 1], // #b80a1c — dark ruby ember
    [0.98, 0.15, 0.2, 1], // #fa2633 — glowing cinder
];

const GALAXY_STAR_COLORS: ReadonlyArray<readonly [number, number, number, number]> = [
    [0.97, 0.98, 1.0, 1], // crisp white starlight
    [0.73, 0.9, 0.99, 1], // icy cyan star
    [0.65, 0.71, 0.99, 1], // soft indigo star
    [0.87, 0.84, 1.0, 1], // lavender star
    [0.95, 0.35, 0.4, 0.9], // faint red giant accent
];

const GALAXY_NEBULA_COLORS: ReadonlyArray<readonly [number, number, number, number]> = [
    [0.31, 0.27, 0.9, 1], // deep cosmic indigo
    [0.49, 0.23, 0.93, 1], // astral violet
    [0.13, 0.78, 0.92, 1], // outer spiral cyan
    [0.88, 0.11, 0.22, 1], // subtle dragon-nebula core glow
];

function createRng(seed: number): () => number {
    let s = seed >>> 0;
    return () => {
        s = (s * 1664525 + 1013904223) >>> 0;
        return s / 4294967296;
    };
}

function clamp(v: number, lo: number, hi: number): number {
    return Math.max(lo, Math.min(hi, v));
}

function solveCubicBezierY(xTarget: number, x1: number, y1: number, x2: number, y2: number): number {
    let t = clamp(xTarget, 0, 1);
    for (let iter = 0; iter < 5; iter += 1) {
        const omt = 1 - t;
        const x = 3 * omt * omt * t * x1 + 3 * omt * t * t * x2 + t * t * t;
        const dx = 3 * omt * omt * x1 + 6 * omt * t * (x2 - x1) + 3 * t * t * (1 - x2);
        if (Math.abs(dx) < 1e-5) break;
        t = clamp(t - (x - xTarget) / dx, 0, 1);
    }
    const omt = 1 - t;
    return 3 * omt * omt * t * y1 + 3 * omt * t * t * y2 + t * t * t;
}

/**
 * Evaluate a single Lottie animated property (`p`, `s`, `r`, or `o`) at `frame`.
 */
export function evaluateLottieProp(prop: LottieAnimatedProp, frame: number): number[] {
    if (prop.a === 0) {
        return typeof prop.k === 'number' ? [prop.k] : [...(prop.k as readonly number[])];
    }
    const frames = prop.k as readonly LottieKeyframe[];
    if (frames.length === 0) return [0];
    if (frame <= frames[0]!.t) return [...frames[0]!.s];
    const last = frames[frames.length - 1]!;
    if (frame >= last.t) return [...last.s];

    for (let idx = 0; idx < frames.length - 1; idx += 1) {
        const k0 = frames[idx]!;
        const k1 = frames[idx + 1]!;
        if (frame >= k0.t && frame <= k1.t) {
            const span = Math.max(1e-4, k1.t - k0.t);
            const rawU = clamp((frame - k0.t) / span, 0, 1);
            const len = Math.max(k0.s.length, k1.s.length);
            const out: number[] = [];
            for (let c = 0; c < len; c += 1) {
                const a = k0.s[c] ?? k0.s[0] ?? 0;
                const b = k1.s[c] ?? k1.s[0] ?? a;
                let eased = rawU;
                if (k0.o && k0.i) {
                    const x1 = k0.o.x[c] ?? k0.o.x[0] ?? 0.42;
                    const y1 = k0.o.y[c] ?? k0.o.y[0] ?? 0;
                    const x2 = k0.i.x[c] ?? k0.i.x[0] ?? 0.58;
                    const y2 = k0.i.y[c] ?? k0.i.y[0] ?? 1;
                    eased = solveCubicBezierY(rawU, x1, y1, x2, y2);
                }
                out.push(a + (b - a) * eased);
            }
            return out;
        }
    }
    return [...last.s];
}

function toCssRgba(c: readonly [number, number, number, number], alphaMul = 1): string {
    const r = Math.round(clamp(c[0], 0, 1) * 255);
    const g = Math.round(clamp(c[1], 0, 1) * 255);
    const b = Math.round(clamp(c[2], 0, 1) * 255);
    const a = clamp((c[3] ?? 1) * alphaMul, 0, 1);
    return `rgba(${r}, ${g}, ${b}, ${a.toFixed(3)})`;
}

/**
 * Build a genuine Lottie v5 JSON animation representing a swirling spiral galaxy starfield
 * and soft astral nebula clouds spanning the `1440x900` stage.
 */
export function createGalaxyLottieData(seed = 202612): LottieParticleAnimationData {
    const rand = createRng(seed);
    const layers: LottieParticleLayer[] = [];

    // 1. Soft spiral nebula clouds (slow breathing glow + drift)
    for (let i = 0; i < 14; i += 1) {
        const arm = i % 2;
        const frac = (i + 0.5) / 14;
        const theta = arm * Math.PI + frac * 2.5 + (rand() - 0.5) * 0.45;
        const radius = 110 + frac * 540;
        const x0 = LOTTIE_W * 0.46 + Math.cos(theta) * radius * 1.15;
        const y0 = LOTTIE_H * 0.5 + Math.sin(theta) * radius * 0.68;
        const driftX = (rand() - 0.5) * 34;
        const driftY = (rand() - 0.5) * 26;
        const diameter = 190 + rand() * 240;
        const baseOp = 6 + rand() * 7;
        const color = GALAXY_NEBULA_COLORS[i % GALAXY_NEBULA_COLORS.length]!;

        layers.push({
            ty: 4,
            nm: `galaxy-nebula-${i}`,
            ip: 0,
            op: LOOP_FRAMES,
            ks: {
                p: {
                    a: 1,
                    k: [
                        { t: 0, s: [x0, y0, 0], o: EASE_IN_OUT_O, i: EASE_IN_OUT_I },
                        { t: LOOP_FRAMES * 0.5, s: [x0 + driftX, y0 + driftY, 0], o: EASE_IN_OUT_O, i: EASE_IN_OUT_I },
                        { t: LOOP_FRAMES, s: [x0, y0, 0] },
                    ],
                },
                s: {
                    a: 1,
                    k: [
                        { t: 0, s: [94, 94, 100], o: EASE_IN_OUT_O, i: EASE_IN_OUT_I },
                        { t: LOOP_FRAMES * 0.5, s: [108, 108, 100], o: EASE_IN_OUT_O, i: EASE_IN_OUT_I },
                        { t: LOOP_FRAMES, s: [94, 94, 100] },
                    ],
                },
                r: { a: 0, k: rand() * 360 },
                o: {
                    a: 1,
                    k: [
                        { t: 0, s: [baseOp], o: EASE_IN_OUT_O, i: EASE_IN_OUT_I },
                        { t: LOOP_FRAMES * 0.5, s: [baseOp * 1.45], o: EASE_IN_OUT_O, i: EASE_IN_OUT_I },
                        { t: LOOP_FRAMES, s: [baseOp] },
                    ],
                },
            },
            shapes: [
                { ty: 'el', nm: 'NebulaDisc', p: { a: 0, k: [0, 0] }, s: { a: 0, k: [diameter, diameter] } },
                { ty: 'fl', nm: 'NebulaFill', c: { a: 0, k: color }, o: { a: 0, k: 100 } },
            ],
            meta: {
                role: 'galaxy-nebula',
                depth: 0.14 + rand() * 0.22,
                glowRadius: diameter * 0.5,
            },
        });
    }

    // 2. Spiral-arm stars & deep-field dust particles
    for (let i = 0; i < 110; i += 1) {
        const isArm = i < 78;
        let x0: number;
        let y0: number;
        if (isArm) {
            const arm = i % 3;
            const distFrac = Math.pow(rand(), 0.72);
            const angle = arm * ((Math.PI * 2) / 3) + distFrac * 3.1 + (rand() - 0.5) * (0.45 + distFrac * 0.45);
            const rad = 45 + distFrac * 740;
            x0 = LOTTIE_W * 0.48 + Math.cos(angle) * rad * 1.05;
            y0 = LOTTIE_H * 0.5 + Math.sin(angle) * rad * 0.65;
        } else {
            x0 = rand() * LOTTIE_W;
            y0 = rand() * LOTTIE_H;
        }

        const orbitDx = (rand() - 0.5) * 22;
        const orbitDy = (rand() - 0.5) * 18;
        const phaseFrame = Math.floor(rand() * (LOOP_FRAMES * 0.5)) + 60;
        const isSparkStar = i % 7 === 0;
        const baseSize = isSparkStar ? 5 + rand() * 5 : 1.4 + rand() * 2.5;
        const minOp = 18 + rand() * 24;
        const peakOp = Math.min(98, minOp + 42 + rand() * 28);
        const color = GALAXY_STAR_COLORS[i % GALAXY_STAR_COLORS.length]!;

        layers.push({
            ty: 4,
            nm: `galaxy-star-${i}`,
            ip: 0,
            op: LOOP_FRAMES,
            ks: {
                p: {
                    a: 1,
                    k: [
                        { t: 0, s: [x0, y0, 0], o: EASE_IN_OUT_O, i: EASE_IN_OUT_I },
                        { t: LOOP_FRAMES * 0.5, s: [x0 + orbitDx, y0 + orbitDy, 0], o: EASE_IN_OUT_O, i: EASE_IN_OUT_I },
                        { t: LOOP_FRAMES, s: [x0, y0, 0] },
                    ],
                },
                s: {
                    a: 1,
                    k: [
                        { t: 0, s: [88, 88, 100], o: EASE_IN_OUT_O, i: EASE_IN_OUT_I },
                        { t: phaseFrame, s: [118, 118, 100], o: EASE_IN_OUT_O, i: EASE_IN_OUT_I },
                        { t: LOOP_FRAMES, s: [88, 88, 100] },
                    ],
                },
                r: {
                    a: 1,
                    k: [
                        { t: 0, s: [0] },
                        { t: LOOP_FRAMES, s: [isSparkStar ? (i % 2 === 0 ? 180 : -180) : 0] },
                    ],
                },
                o: {
                    a: 1,
                    k: [
                        { t: 0, s: [minOp], o: EASE_IN_OUT_O, i: EASE_IN_OUT_I },
                        { t: phaseFrame, s: [peakOp], o: EASE_IN_OUT_O, i: EASE_IN_OUT_I },
                        { t: Math.min(LOOP_FRAMES - 1, phaseFrame + 180), s: [minOp * 0.85], o: EASE_IN_OUT_O, i: EASE_IN_OUT_I },
                        { t: LOOP_FRAMES, s: [minOp] },
                    ],
                },
            },
            shapes: [
                isSparkStar
                    ? {
                          ty: 'sr',
                          nm: 'StarTwinkle',
                          pt: { a: 0, k: 4 },
                          p: { a: 0, k: [0, 0] },
                          ir: { a: 0, k: baseSize * 0.24 },
                          or: { a: 0, k: baseSize },
                      }
                    : {
                          ty: 'el',
                          nm: 'StarDot',
                          p: { a: 0, k: [0, 0] },
                          s: { a: 0, k: [baseSize, baseSize] },
                      },
                { ty: 'fl', nm: 'StarFill', c: { a: 0, k: color }, o: { a: 0, k: 100 } },
            ],
            meta: {
                role: 'galaxy-star',
                depth: 0.2 + rand() * 0.75,
                glowRadius: baseSize * (isSparkStar ? 2.4 : 2.1),
            },
        });
    }

    return {
        v: '5.9.6',
        fr: LOTTIE_FPS,
        ip: 0,
        op: LOOP_FRAMES,
        w: LOTTIE_W,
        h: LOTTIE_H,
        nm: 'medusa-galaxy-backdrop',
        layers,
    };
}

/**
 * Build a genuine Lottie v5 JSON animation of floating dragon-red embers and 4-point
 * sparks swirling around Medusa and drifting across the landing canvas.
 */
export function createDragonRedParticlesLottieData(seed = 88421): LottieParticleAnimationData {
    const rand = createRng(seed);
    const layers: LottieParticleLayer[] = [];
    const total = 56;

    for (let i = 0; i < total; i += 1) {
        // Cluster two-thirds around Medusa's crown on the left half; spread the rest subtly across the viewport
        const nearMedusa = i < 38;
        const baseX = nearMedusa ? LOTTIE_W * (0.12 + rand() * 0.38) : LOTTIE_W * (0.08 + rand() * 0.84);
        const baseY = nearMedusa ? LOTTIE_H * (0.18 + rand() * 0.64) : LOTTIE_H * (0.12 + rand() * 0.76);
        const swayX = (rand() - 0.38) * 90;
        const riseY = -(42 + rand() * 88);
        const midX = baseX + swayX * 0.55 + (rand() - 0.5) * 36;
        const midY = baseY + riseY * 0.55;
        const peakFrame = Math.floor(LOOP_FRAMES * (0.35 + rand() * 0.3));
        const isSpark = i % 4 === 0;
        const size = isSpark ? 5.2 + rand() * 4.5 : 3.2 + rand() * 5.2;
        const peakOp = 55 + rand() * 40;
        const color = DRAGON_RED_COLORS[i % DRAGON_RED_COLORS.length]!;

        layers.push({
            ty: 4,
            nm: `dragon-red-particle-${i}`,
            ip: 0,
            op: LOOP_FRAMES,
            ks: {
                p: {
                    a: 1,
                    k: [
                        { t: 0, s: [baseX, baseY, 0], o: EASE_IN_OUT_O, i: EASE_IN_OUT_I },
                        { t: LOOP_FRAMES * 0.45, s: [midX, midY, 0], o: EASE_IN_OUT_O, i: EASE_IN_OUT_I },
                        { t: LOOP_FRAMES * 0.78, s: [baseX + swayX, baseY + riseY, 0], o: EASE_IN_OUT_O, i: EASE_IN_OUT_I },
                        { t: LOOP_FRAMES, s: [baseX, baseY, 0] },
                    ],
                },
                s: {
                    a: 1,
                    k: [
                        { t: 0, s: [35, 35, 100], o: EASE_IN_OUT_O, i: EASE_IN_OUT_I },
                        { t: peakFrame, s: [115, 115, 100], o: EASE_IN_OUT_O, i: EASE_IN_OUT_I },
                        { t: LOOP_FRAMES, s: [35, 35, 100] },
                    ],
                },
                r: {
                    a: 1,
                    k: [
                        { t: 0, s: [0] },
                        { t: LOOP_FRAMES, s: [i % 2 === 0 ? 240 : -240] },
                    ],
                },
                o: {
                    a: 1,
                    k: [
                        { t: 0, s: [14], o: EASE_IN_OUT_O, i: EASE_IN_OUT_I },
                        { t: peakFrame * 0.55, s: [peakOp], o: EASE_IN_OUT_O, i: EASE_IN_OUT_I },
                        { t: Math.min(LOOP_FRAMES - 1, Math.floor(LOOP_FRAMES * 0.85)), s: [peakOp * 0.45], o: EASE_IN_OUT_O, i: EASE_IN_OUT_I },
                        { t: LOOP_FRAMES, s: [14] },
                    ],
                },
            },
            shapes: [
                isSpark
                    ? {
                          ty: 'sr',
                          nm: 'DragonSpark',
                          pt: { a: 0, k: 4 },
                          p: { a: 0, k: [0, 0] },
                          ir: { a: 0, k: size * 0.25 },
                          or: { a: 0, k: size },
                      }
                    : {
                          ty: 'el',
                          nm: 'DragonEmber',
                          p: { a: 0, k: [0, 0] },
                          s: { a: 0, k: [size, size] },
                      },
                { ty: 'fl', nm: 'DragonRedFill', c: { a: 0, k: color }, o: { a: 0, k: 100 } },
            ],
            meta: {
                role: isSpark ? 'dragon-spark' : 'dragon-ember',
                depth: 0.3 + rand() * 0.7,
                glowRadius: size * (isSpark ? 2.8 : 3.2),
            },
        });
    }

    return {
        v: '5.9.6',
        fr: LOTTIE_FPS,
        ip: 0,
        op: LOOP_FRAMES,
        w: LOTTIE_W,
        h: LOTTIE_H,
        nm: 'medusa-dragon-red-particles',
        layers,
    };
}

function drawFourPointSpark(ctx: CanvasRenderingContext2D, radius: number): void {
    const inner = radius * 0.25;
    ctx.beginPath();
    for (let k = 0; k < 8; k += 1) {
        const ang = (k * Math.PI) / 4;
        const r = k % 2 === 0 ? radius : inner;
        const px = Math.cos(ang) * r;
        const py = Math.sin(ang) * r;
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
}

/**
 * Create a self-contained Canvas2D Lottie particle renderer bound to a specific
 * `LottieParticleAnimationData` asset. Safely operates when 2D canvas is stubbed (JSDOM).
 */
export function createLottieParticlePlayer(
    canvas: HTMLCanvasElement,
    data: LottieParticleAnimationData,
    opts?: LottieParticlePlayerOptions,
): LottieParticlePlayer {
    const speed = opts?.speed ?? 1;
    const parallaxPx = opts?.parallaxPx ?? 18;

    let ctx: CanvasRenderingContext2D | null = null;
    try {
        ctx = canvas.getContext('2d');
    } catch {
        ctx = null;
    }

    let cw = 1280;
    let ch = 720;
    let dpr = 1;
    let currentFrame = 0;
    let targetNx = 0.5;
    let targetNy = 0.5;
    let pointerNx = 0.5;
    let pointerNy = 0.5;
    let bursts: BurstEmber[] = [];

    const drawLayer = (layer: LottieParticleLayer, frame: number): void => {
        if (!ctx) return;
        const localFrame = ((frame % layer.op) + layer.op) % layer.op;
        const pos = evaluateLottieProp(layer.ks.p, localFrame);
        const scale = evaluateLottieProp(layer.ks.s, localFrame);
        const rot = evaluateLottieProp(layer.ks.r, localFrame)[0] ?? 0;
        const opacity = clamp((evaluateLottieProp(layer.ks.o, localFrame)[0] ?? 100) / 100, 0, 1);
        if (opacity <= 0.005) return;

        const shape = layer.shapes[0];
        const fill = layer.shapes[1];
        if (!shape || !fill?.c) return;

        const sx = (pos[0] ?? 0) * (cw / data.w) + (pointerNx - 0.5) * parallaxPx * layer.meta.depth;
        const sy = (pos[1] ?? 0) * (ch / data.h) + (pointerNy - 0.5) * parallaxPx * layer.meta.depth;
        const scX = (scale[0] ?? 100) / 100;
        const scY = (scale[1] ?? 100) / 100;
        const fillColor = fill.c.k;

        ctx.save();
        ctx.translate(sx, sy);
        if (rot !== 0) ctx.rotate((rot * Math.PI) / 180);
        ctx.scale(scX, scY);

        if (layer.meta.role === 'galaxy-nebula') {
            const rad = ((shape.s?.k[0] ?? 200) * 0.5 * Math.min(cw / data.w, ch / data.h));
            const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, Math.max(1, rad));
            grad.addColorStop(0, toCssRgba(fillColor, opacity));
            grad.addColorStop(0.48, toCssRgba(fillColor, opacity * 0.42));
            grad.addColorStop(1, toCssRgba(fillColor, 0));
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.arc(0, 0, Math.max(1, rad), 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
            return;
        }

        const glow = layer.meta.glowRadius;
        if (glow > 0) {
            const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, glow);
            grad.addColorStop(0, toCssRgba(fillColor, opacity * 0.55));
            grad.addColorStop(0.55, toCssRgba(fillColor, opacity * 0.16));
            grad.addColorStop(1, toCssRgba(fillColor, 0));
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.arc(0, 0, glow, 0, Math.PI * 2);
            ctx.fill();
        }

        ctx.fillStyle = toCssRgba(fillColor, opacity);
        if (shape.ty === 'sr') {
            drawFourPointSpark(ctx, shape.or?.k ?? 5);
        } else {
            const r = (shape.s?.k[0] ?? 3) * 0.5;
            ctx.beginPath();
            ctx.arc(0, 0, Math.max(0.5, r), 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.restore();
    };

    const drawBursts = (): void => {
        if (!ctx || bursts.length === 0) return;
        for (const b of bursts) {
            const lifeU = clamp(b.age / b.life, 0, 1);
            const alpha = (1 - lifeU) * 0.92;
            if (alpha <= 0.01) continue;
            ctx.save();
            ctx.translate(b.x, b.y);
            ctx.globalAlpha = alpha;
            const halo = ctx.createRadialGradient(0, 0, 0, 0, 0, b.size * 3.4);
            halo.addColorStop(0, b.color);
            halo.addColorStop(1, 'rgba(239, 24, 35, 0)');
            ctx.fillStyle = halo;
            ctx.beginPath();
            ctx.arc(0, 0, b.size * 3.4, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = b.color;
            if (b.spark) {
                drawFourPointSpark(ctx, b.size * (1 - lifeU * 0.35));
            } else {
                ctx.beginPath();
                ctx.arc(0, 0, Math.max(0.7, b.size * 0.5 * (1 - lifeU * 0.3)), 0, Math.PI * 2);
                ctx.fill();
            }
            ctx.restore();
        }
    };

    return {
        canvas,
        getData: () => data,
        setPointer(nx: number | null, ny: number | null): void {
            targetNx = nx === null ? 0.5 : clamp(nx, 0, 1);
            targetNy = ny === null ? 0.5 : clamp(ny, 0, 1);
        },
        triggerBurst(nx: number, ny: number, count = 14): void {
            const originX = clamp(nx, 0, 1) * cw;
            const originY = clamp(ny, 0, 1) * ch;
            for (let i = 0; i < count; i += 1) {
                const ang = (Math.PI * 2 * i) / count + ((i % 3) - 1) * 0.25;
                const spd = 48 + (i % 5) * 28;
                const c = DRAGON_RED_COLORS[i % DRAGON_RED_COLORS.length]!;
                bursts.push({
                    x: originX,
                    y: originY,
                    vx: Math.cos(ang) * spd,
                    vy: Math.sin(ang) * spd - 18,
                    age: 0,
                    life: 0.55 + (i % 4) * 0.14,
                    size: 3.2 + (i % 3) * 1.4,
                    color: toCssRgba(c, 1),
                    spark: i % 2 === 0,
                });
            }
        },
        resize(width: number, height: number, nextDpr: number): void {
            cw = Math.max(1, width);
            ch = Math.max(1, height);
            dpr = Math.max(1, nextDpr);
            canvas.width = Math.round(cw * dpr);
            canvas.height = Math.round(ch * dpr);
        },
        step(dt: number): void {
            const span = Math.max(1, data.op - data.ip);
            currentFrame = (currentFrame + dt * data.fr * speed) % span;
            const follow = Math.min(1, dt * 4.5);
            pointerNx += (targetNx - pointerNx) * follow;
            pointerNy += (targetNy - pointerNy) * follow;

            if (bursts.length > 0) {
                bursts = bursts.filter((b) => {
                    b.age += dt;
                    b.x += b.vx * dt;
                    b.y += b.vy * dt;
                    b.vx *= 1 - Math.min(0.9, dt * 2.4);
                    b.vy = b.vy * (1 - Math.min(0.9, dt * 2.4)) - 14 * dt;
                    return b.age < b.life;
                });
            }

            if (!ctx) return;
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            ctx.clearRect(0, 0, cw, ch);
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            for (const layer of data.layers) {
                drawLayer(layer, currentFrame);
            }
            drawBursts();
            ctx.restore();
        },
        destroy(): void {
            bursts = [];
            if (ctx) {
                ctx.setTransform(1, 0, 0, 1, 0, 0);
                ctx.clearRect(0, 0, canvas.width, canvas.height);
            }
        },
    };
}
