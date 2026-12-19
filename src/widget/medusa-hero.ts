// Interactive WebGL + Canvas2D Medusa landing stage:
// renders the decomposed Medusa silhouette portrait (`MEDUSA_STRIKE_DATA`) with 6 individually
// articulated snakes in WebGL (`gl`), reactive hair motion, individual cursor dragging with
// spring-back physics, tap-to-strike shockwaves (`fx`), and multi-snake lunge attacks onto
// clicked right-side launch cards before navigation.
import {
    createDragonRedParticlesLottieData,
    createGalaxyLottieData,
    createLottieParticlePlayer,
} from './medusa-lottie';
import { mountQuoteMarquee, type QuoteMarqueeHandle } from './quote-marquee';
import { MEDUSA_STRIKE_DATA, type MedusaSnakePart, type MedusaTexturePart } from './medusa-strike-data';
import { buildBaseFaceRgba, buildHeadTongueRgba, buildNeckRgba } from './medusa-textures';

export interface MedusaHeroOptions {
    /** Custom navigation handler (defaults to `window.location.assign(href)`). */
    onNavigate?: (href: string) => void;
    /** Strike bite delay before navigating in milliseconds (defaults to `560`). */
    attackDurationMs?: number;
    /** Cyberpunk boot glitch duration in milliseconds before the full page settles (defaults to `950`). */
    bootDurationMs?: number;
}

export interface MedusaHeroHandle {
    destroy(): void;
    /** Test/inspection snapshot of the 6 articulated snakes. */
    getSnakes(): ReadonlyArray<{ id: number; state: 'idle' | 'dragging' | 'attack'; headX: number; headY: number }>;
}

interface Pt2 {
    0: number;
    1: number;
}

interface LoadedPart extends MedusaTexturePart {
    t?: WebGLTexture | null;
}

interface StrikeState {
    t: number;
    x: number;
    y: number;
    sx: number;
    sy: number;
    started: boolean;
    bit: boolean;
}

interface LiveSnake extends Omit<MedusaSnakePart, 'neck' | 'head'> {
    neck: LoadedPart;
    head: LoadedPart;
    i: number;
    n: number;
    J: readonly [number, number];
    ox: number;
    oy: number;
    vx: number;
    vy: number;
    rot: number;
    flip: boolean;
    phase: number;
    atk: StrikeState | null;
    held: { ox: number; oy: number } | null;
    watch?: { x: number; y: number; t: number };
    heat: number;
    z: number;
    faceRad: number;
    pts: Array<[number, number]>;
    thin: number;
    tan: number[];
}

interface MarkRing {
    x: number;
    y: number;
    t: number;
    ring?: boolean;
}

interface ActivePointer {
    x: number;
    y: number;
    cx: number;
    cy: number;
    moved: boolean;
    at: number;
    hit: { s: LiveSnake; u: number } | null;
    o?: [number, number];
    s?: LiveSnake;
}

const REACH = 46; // neck joint to snout in Medusa world coordinates
const ART_CENTER_X = 279;
const ART_CENTER_Y = 262;
const ART_FRAME_W = 420;
const ART_FRAME_H = 480;

function parseHexRgb(raw: string, fallback: [number, number, number]): [number, number, number] {
    const clean = raw.trim();
    const m = /^#([0-9a-f]{6})$/i.exec(clean);
    if (!m) return fallback;
    const hex = m[1]!;
    return [
        parseInt(hex.slice(0, 2), 16) / 255,
        parseInt(hex.slice(2, 4), 16) / 255,
        parseInt(hex.slice(4, 6), 16) / 255,
    ];
}

const wrapAngle = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));
const smoothstep = (t: number): number => t * t * (3 - 2 * t);
const weight = (u: number): number => u * u * (3 - 2 * u) * 0.35 + Math.pow(u, 1.6) * 0.65;

/**
 * Mount the WebGL + Canvas2D Medusa strike hero centered on `#medusa-stage`, allowing users
 * to drag individual snakes across the screen, tap anywhere to strike, and click right-side
 * `a.card[href]` buttons to trigger a multi-serpent lunge attack before navigating.
 */
export function mountMedusaLandingHero(doc: Document, opts?: MedusaHeroOptions): MedusaHeroHandle {
    const stageEl = doc.getElementById('medusa-stage');
    if (!stageEl) {
        return { destroy: () => undefined, getSnakes: () => [] };
    }

    const win = doc.defaultView;
    const reduced = win?.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches ?? false;
    const calm = reduced ? 0.25 : 1;
    const attackDurationMs = opts?.attackDurationMs ?? 560;
    const bootDurSec = reduced ? 0 : Math.max(0, (opts?.bootDurationMs ?? 950) / 1000);
    const navigate =
        opts?.onNavigate ??
        ((href: string) => {
            win?.location?.assign(href);
        });

    const setBootPhase = (phase: 'booting' | 'revealing' | 'ready'): void => {
        doc.documentElement.dataset.medusaBoot = phase;
        stageEl.dataset.bootState = phase;
        if (phase === 'revealing') {
            triggerAllTextGlitches();
        }
    };

    // Clear any prior DOM and make stage ready for direct dragging & tap-to-strike
    stageEl.replaceChildren();
    stageEl.style.cursor = 'crosshair';
    if (doc.body) {
        doc.body.style.cursor = 'crosshair';
    }
    stageEl.style.touchAction = 'none';

    // 1. Mount deep-space Lottie galaxy backdrop (`lottie-galaxy`), full-viewport dragon-red
    //    Lottie particles (`lottie-dragon-particles`), and WebGL (`gl`) + 2D mark (`fx`) overlays.
    //    All layers keep `pointer-events: none` so snakes and embers flow seamlessly behind/over cards.
    const makeOverlayCanvas = (id: string, role: string, zIndex: string): HTMLCanvasElement => {
        const el = doc.createElement('canvas');
        el.id = id;
        el.dataset.lottieRole = role;
        el.setAttribute('aria-hidden', 'true');
        Object.assign(el.style, {
            position: 'fixed',
            inset: '0',
            width: '100%',
            height: '100%',
            display: 'block',
            pointerEvents: 'none',
            zIndex,
        });
        return el;
    };

    const galaxyCanvas = makeOverlayCanvas('lottie-galaxy', 'galaxy', '1');
    const dragonCanvas = makeOverlayCanvas('lottie-dragon-particles', 'dragon-red', '34');
    const cv = makeOverlayCanvas('gl', 'medusa-webgl', '35');
    const fx = doc.createElement('canvas');
    fx.id = 'fx';
    fx.setAttribute('role', 'img');
    fx.setAttribute('aria-label', 'Medusa with six moving snakes. Press space to make them strike.');
    Object.assign(fx.style, {
        position: 'fixed',
        inset: '0',
        width: '100%',
        height: '100%',
        display: 'block',
        pointerEvents: 'none',
        zIndex: '36',
    });

    doc.body.append(galaxyCanvas, dragonCanvas, cv, fx);

    const galaxyPlayer = createLottieParticlePlayer(galaxyCanvas, createGalaxyLottieData(), {
        speed: reduced ? 0.2 : 1,
        parallaxPx: 14 * calm,
    });
    const dragonPlayer = createLottieParticlePlayer(dragonCanvas, createDragonRedParticlesLottieData(), {
        speed: reduced ? 0.2 : 1,
        parallaxPx: 26 * calm,
    });

    // Right-to-left customizable quote marquee synced with Canvas settings (`vela.quoteMarquee`)
    const quoteHost = doc.createElement('div');
    quoteHost.id = 'medusa-quote-marquee';
    Object.assign(quoteHost.style, {
        position: 'fixed',
        left: '0',
        right: '0',
        bottom: '0',
        zIndex: '38',
        pointerEvents: 'auto',
    });
    doc.body.appendChild(quoteHost);
    const quoteMarquee: QuoteMarqueeHandle = mountQuoteMarquee(quoteHost, doc, { variant: 'hero' });

    // Hybrid Matrix-letter + cyberpunk RGB chromatic glitch engine with organic random timing
    const MATRIX_GLYPHS = 'ｱｲｳｴｵｶｷｸｹｺｻｼｽｾｿﾀﾁﾂﾃﾄﾅﾆﾇﾈﾉﾊﾋﾌﾍﾎﾏﾐﾑﾒﾓﾔﾕﾖﾗﾘﾙﾚﾛﾜﾝ0123456789#$%&*+<>';
    const glitchEls = [...doc.querySelectorAll<HTMLElement>('.cyber-glitch')];
    const glitchTimers = new Set<ReturnType<typeof setTimeout>>();
    const glitchStates = glitchEls.map((el) => ({
        el,
        original: el.dataset.glitch ?? el.textContent ?? '',
        busy: false,
    }));

    const scheduleTimer = (fn: () => void, ms: number): ReturnType<typeof setTimeout> => {
        const id = setTimeout(() => {
            glitchTimers.delete(id);
            if (!destroyed) fn();
        }, ms);
        glitchTimers.add(id);
        return id;
    };

    const runTextGlitchBurst = (entry: (typeof glitchStates)[number], steps = 7): void => {
        if (destroyed || reduced || entry.busy || entry.original.length === 0) return;
        entry.busy = true;
        entry.el.dataset.glitching = '1';
        let step = 0;

        const frame = (): void => {
            if (destroyed) return;
            step += 1;
            if (step >= steps) {
                entry.el.textContent = entry.original;
                entry.el.dataset.glitch = entry.original;
                delete entry.el.dataset.glitching;
                entry.busy = false;
                return;
            }
            const chars = [...entry.original];
            const progress = step / steps;
            const scrambled = chars
                .map((ch, idx) => {
                    if (ch === ' ') return ch;
                    // Left-to-right gradual lock + random mid-word Matrix glyph swap
                    const lockThreshold = progress * chars.length;
                    const chance = idx < lockThreshold ? 0.16 : 0.48;
                    if (Math.random() < chance) {
                        return MATRIX_GLYPHS[Math.floor(Math.random() * MATRIX_GLYPHS.length)]!;
                    }
                    return ch;
                })
                .join('');
            entry.el.textContent = scrambled;
            entry.el.dataset.glitch = scrambled;
            scheduleTimer(frame, 36 + Math.floor(Math.random() * 24));
        };

        frame();
    };

    const triggerAllTextGlitches = (): void => {
        glitchStates.forEach((entry, idx) => {
            scheduleTimer(() => runTextGlitchBurst(entry, 8), idx * 65);
        });
    };

    if (!reduced) {
        glitchStates.forEach((entry) => {
            const loopRandom = (): void => {
                runTextGlitchBurst(entry, 6 + Math.floor(Math.random() * 4));
                scheduleTimer(loopRandom, 1800 + Math.random() * 3400);
            };
            scheduleTimer(loopRandom, 900 + Math.random() * 2400);
        });
    }

    let g2: CanvasRenderingContext2D | null = null;
    try {
        g2 = fx.getContext('2d');
    } catch {
        g2 = null;
    }

    let gl: WebGLRenderingContext | null = null;
    try {
        gl = cv.getContext('webgl', { premultipliedAlpha: true, antialias: true });
    } catch {
        gl = null;
    }

    let uV: WebGLUniformLocation | null = null;
    let uC: WebGLUniformLocation | null = null;
    let uR: WebGLUniformLocation | null = null;
    let uP: WebGLUniformLocation | null = null;
    let aP = -1;
    let aU = -1;
    let glProgram: WebGLProgram | null = null;
    let glBuffer: WebGLBuffer | null = null;
    const allocatedTextures: WebGLTexture[] = [];

    if (gl) {
        const compileShader = (type: number, source: string): WebGLShader | null => {
            const o = gl!.createShader(type);
            if (!o) return null;
            gl!.shaderSource(o, source);
            gl!.compileShader(o);
            return o;
        };
        const pr = gl.createProgram();
        const vs = compileShader(
            gl.VERTEX_SHADER,
            'attribute vec2 p,u;uniform vec4 v;varying vec2 t;void main(){t=u;gl_Position=vec4(p*v.xy+v.zw,0.,1.);}',
        );
        const fs = compileShader(
            gl.FRAGMENT_SHADER,
            'precision mediump float;uniform sampler2D s;uniform vec3 c,r;uniform float p;varying vec2 t;void main(){vec4 d=texture2D(s,t);float a=d.a;if(p>0.5){gl_FragColor=vec4(c*a,a);return;}vec3 sh=vec3(0.055,0.068,0.105);vec3 b=mix(sh,c,d.r);vec3 col=mix(b,r,d.g);gl_FragColor=vec4(col*a,a);}',
        );
        if (pr && vs && fs) {
            gl.attachShader(pr, vs);
            gl.attachShader(pr, fs);
            gl.linkProgram(pr);
            gl.useProgram(pr);
            gl.deleteShader(vs);
            gl.deleteShader(fs);
            aP = gl.getAttribLocation(pr, 'p');
            aU = gl.getAttribLocation(pr, 'u');
            uV = gl.getUniformLocation(pr, 'v');
            uC = gl.getUniformLocation(pr, 'c');
            uR = gl.getUniformLocation(pr, 'r');
            uP = gl.getUniformLocation(pr, 'p');
            gl.enableVertexAttribArray(aP);
            gl.enableVertexAttribArray(aU);
            gl.enable(gl.BLEND);
            gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
            glBuffer = gl.createBuffer();
            gl.bindBuffer(gl.ARRAY_BUFFER, glBuffer);
            glProgram = pr;
        }
    }

    const basePart: LoadedPart = { ...MEDUSA_STRIKE_DATA.base, t: null };
    const snakes: LiveSnake[] = MEDUSA_STRIKE_DATA.snakes.map((d, i) => {
        const n = d.path.length;
        const J = d.path[n - 1]!;
        return {
            name: d.name,
            face: d.face,
            path: d.path,
            ext: d.ext,
            neck: { ...d.neck, t: null },
            head: { ...d.head, t: null },
            i,
            n,
            J,
            ox: 0,
            oy: 0,
            vx: 0,
            vy: 0,
            rot: 0,
            flip: false,
            phase: i * 1.9,
            atk: null,
            held: null,
            heat: 0,
            z: i,
            faceRad: (d.face * Math.PI) / 180,
            pts: d.path.map(([x, y]) => [x, y]),
            thin: 1,
            tan: d.path.map((_p, k) => {
                const a = d.path[Math.max(k - 1, 0)]!;
                const b = d.path[Math.min(k + 1, n - 1)]!;
                return Math.atan2(b[1] - a[1], b[0] - a[0]);
            }),
        };
    });

    function loadTex(
        part: LoadedPart,
        transform: (srcRgba: Uint8Array | Uint8ClampedArray, w: number, h: number) => Uint8Array,
    ): Promise<void> {
        if (!gl || typeof Image === 'undefined') return Promise.resolve();
        return new Promise((resolve) => {
            const img = new Image();
            img.onload = () => {
                if (destroyed || !gl) {
                    resolve();
                    return;
                }
                const texObj = gl.createTexture();
                if (!texObj) {
                    resolve();
                    return;
                }
                allocatedTextures.push(texObj);
                gl.bindTexture(gl.TEXTURE_2D, texObj);
                const w = img.naturalWidth || img.width;
                const h = img.naturalHeight || img.height;
                let uploadedRgba = false;
                if (w > 0 && h > 0) {
                    const tmp = doc.createElement('canvas');
                    tmp.width = w;
                    tmp.height = h;
                    const tctx = tmp.getContext('2d');
                    if (tctx) {
                        tctx.drawImage(img, 0, 0, w, h);
                        const srcData = tctx.getImageData(0, 0, w, h).data;
                        const processed = transform(srcData, w, h);
                        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, 0);
                        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, processed);
                        uploadedRgba = true;
                    }
                }
                if (!uploadedRgba) {
                    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img);
                }
                for (const [k, v] of [
                    [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
                    [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
                    [gl.TEXTURE_MIN_FILTER, gl.LINEAR],
                    [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
                ] as const) {
                    gl.texParameteri(gl.TEXTURE_2D, k, v);
                }
                part.t = texObj;
                resolve();
            };
            img.onerror = () => resolve();
            img.src = part.src;
        });
    }

    function drawMesh(texObj: WebGLTexture | null | undefined, verts: number[]): void {
        if (!gl || !texObj || aP < 0 || aU < 0) return;
        gl.bindTexture(gl.TEXTURE_2D, texObj);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.STREAM_DRAW);
        gl.vertexAttribPointer(aP, 2, gl.FLOAT, false, 16, 0);
        gl.vertexAttribPointer(aU, 2, gl.FLOAT, false, 16, 8);
        gl.drawArrays(gl.TRIANGLES, 0, verts.length / 4);
    }

    let T = 0;
    let view = { s: 1, x: 0, y: 0 };
    let cw = 1280;
    let ch = 800;
    let dpr = 1;
    let ink: [number, number, number] = [0.875, 0.89, 0.91];
    let paper: [number, number, number] = [0.027, 0.031, 0.043];
    let mark = '#ef1823';
    let tongueRgb: [number, number, number] = [0.95, 0.09, 0.14];
    let marks: MarkRing[] = [];
    let mouse: Pt2 | null = null;
    let zTop = 10;
    let texturesReady = false;
    let bootElapsed = 0;
    let bootDone = bootDurSec <= 0;
    let destroyed = false;
    let rafId: number | null = null;
    let lastTs = 0;
    let pendingNav: { card: HTMLAnchorElement; href: string; startedAt: number } | null = null;

    setBootPhase(bootDone ? 'ready' : 'booting');

    function syncColors(): void {
        try {
            const c = win?.getComputedStyle?.(doc.documentElement);
            if (!c) return;
            ink = parseHexRgb(c.getPropertyValue('--ink'), [0.875, 0.89, 0.91]);
            paper = parseHexRgb(c.getPropertyValue('--bg'), [0.027, 0.031, 0.043]);
            const rawMark = c.getPropertyValue('--mark').trim();
            if (rawMark) mark = rawMark;
            tongueRgb = parseHexRgb(mark, [0.95, 0.09, 0.14]);
        } catch {
            /* keep defaults in partial environments */
        }
    }

    function syncViewport(): void {
        dpr = Math.min(win?.devicePixelRatio || 1, 2);
        const docEl = doc.documentElement;
        cw = fx.clientWidth || win?.innerWidth || docEl.clientWidth || 1280;
        ch = fx.clientHeight || win?.innerHeight || docEl.clientHeight || 800;
        for (const c of [cv, fx]) {
            const targetW = Math.max(1, Math.round(cw * dpr));
            const targetH = Math.max(1, Math.round(ch * dpr));
            if (c.width !== targetW || c.height !== targetH) {
                c.width = targetW;
                c.height = targetH;
            }
        }
        galaxyPlayer.resize(cw, ch, dpr);
        dragonPlayer.resize(cw, ch, dpr);
        const rect = stageEl!.getBoundingClientRect();
        const sw = rect.width > 0 ? rect.width : cw * 0.5;
        const sh = rect.height > 0 ? rect.height : ch;
        const s = Math.min(sw / ART_FRAME_W, sh / ART_FRAME_H);
        const centerX = rect.width > 0 ? rect.left + sw * 0.5 : cw * 0.5;
        const centerY = rect.height > 0 ? rect.top + sh * 0.5 : ch * 0.5;
        view = {
            s: Math.max(0.2, s),
            x: centerX - ART_CENTER_X * Math.max(0.2, s),
            y: centerY - ART_CENTER_Y * Math.max(0.2, s),
        };
    }

    const toWorld = (clientX: number, clientY: number): [number, number] => [
        (clientX - view.x) / view.s,
        (clientY - view.y) / view.s,
    ];

    // Gentle living breeze through the serpentine hair + cyberpunk horizontal slice glitch during boot.
    function bootSliceJitter(y: number): number {
        if (bootDone || bootDurSec <= 0) return 0;
        const bootT = clamp(bootElapsed / bootDurSec, 0, 1);
        const band = Math.floor((y + bootElapsed * 140) / 13);
        const signal = Math.sin(band * 17.3 + bootElapsed * 56);
        if (Math.abs(signal) < 0.56) return 0;
        const decay = (1 - bootT) * (1 - bootT);
        return Math.sign(signal) * (Math.abs(signal) - 0.56) * 58 * decay;
    }

    function wave(x: number, y: number): [number, number] {
        const k = Math.min(1, Math.max(0, (Math.hypot(x - 355, y - 330) - 75) / 150)) * 2.6 * calm;
        return [x + k * Math.sin(y * 0.035 + T * 1.7) + bootSliceJitter(y), y + k * Math.sin(x * 0.03 - T * 2.1)];
    }

    function updateCurve(s: LiveSnake): void {
        const n = s.n;
        const R = s.path[0]!;
        const pts: Array<[number, number]> = [];
        const dist = Math.hypot(s.ox, s.oy);
        const straight = clamp((dist - 40) / 300, 0, 0.65);
        const Ex = s.J[0] + s.ox;
        const Ey = s.J[1] + s.oy;
        const L = Math.hypot(Ex - R[0], Ey - R[1]) || 1;
        const nx = -(Ey - R[1]) / L;
        const ny = (Ex - R[0]) / L;

        for (let k = 0; k < n; k += 1) {
            const u = k / (n - 1);
            const p = s.path[k]!;
            const w = weight(u);
            const a = s.tan[k]!;
            let x = p[0] + s.ox * w;
            let y = p[1] + s.oy * w;
            const sway = Math.sin(u * 5.5 - T * (2.4 + s.heat * 9) + s.phase) * u * (4.2 + s.heat * 3) * calm;
            x += -Math.sin(a) * sway;
            y += Math.cos(a) * sway;
            const slither = Math.sin(u * Math.PI * 2.2 - T * 7) * Math.sin(u * Math.PI) * Math.min(dist, 220) * 0.13;
            const b = straight * smoothstep(Math.min(1, u * 1.6));
            x = x * (1 - b) + (R[0] + (Ex - R[0]) * u + nx * slither) * b;
            y = y * (1 - b) + (R[1] + (Ey - R[1]) * u + ny * slither) * b;
            pts.push(wave(x, y));
        }
        s.pts = pts;
        s.thin = 1 - clamp((dist - 60) / 700, 0, 0.3);
    }

    function headXf(s: LiveSnake): { p: [number, number]; bend: number } {
        const p = s.pts[s.n - 1]!;
        const q = s.pts[Math.max(0, s.n - 5)]!;
        const refPrev = s.path[Math.max(0, s.n - 5)]!;
        const bend = wrapAngle(Math.atan2(p[1] - q[1], p[0] - q[0]) - Math.atan2(s.J[1] - refPrev[1], s.J[0] - refPrev[0]));
        return { p, bend };
    }

    function headPoint(s: LiveSnake, h: { p: [number, number] }, x: number, y: number): [number, number] {
        let dx = x - s.J[0];
        let dy = y - s.J[1];
        if (s.flip) {
            const c = Math.cos(s.faceRad);
            const sn = Math.sin(s.faceRad);
            const al = dx * c + dy * sn;
            const ac = -dx * sn + dy * c;
            dx = al * c + ac * sn;
            dy = al * sn - ac * c;
        }
        const c = Math.cos(s.rot);
        const sn = Math.sin(s.rot);
        return [h.p[0] + dx * c - dy * sn, h.p[1] + dx * sn + dy * c];
    }

    function drawSnakeMesh(s: LiveSnake, ghost = false): void {
        const h = headXf(s);
        const N = s.neck;
        const v: number[] = [];

        const row = (k: number): number[][] => {
            const p = s.path[k]!;
            const a = s.tan[k]!;
            const q = s.pts[k]!;
            const nextPt = s.pts[Math.min(k + 1, s.n - 1)]!;
            const prevPt = s.pts[Math.max(k - 1, 0)]!;
            const a2 = Math.atan2(nextPt[1] - prevPt[1], nextPt[0] - prevPt[0]);
            const th = 1 - (1 - s.thin) * Math.sin((Math.PI * k) / (s.n - 1));
            const extPair = s.ext[k]!;
            return [1, 0, -1].map((side) => {
                const d = side > 0 ? extPair[0] : side < 0 ? -extPair[1] : 0;
                const ux = p[0] - Math.sin(a) * d;
                const uy = p[1] + Math.cos(a) * d;
                return [
                    q[0] - Math.sin(a2) * d * th,
                    q[1] + Math.cos(a2) * d * th,
                    (ux - N.x) / N.w,
                    (uy - N.y) / N.h,
                ];
            });
        };

        let prev = row(0);
        for (let k = 1; k < s.n; k += 1) {
            const cur = row(k);
            for (let j = 0; j < 2; j += 1) {
                v.push(...prev[j]!, ...prev[j + 1]!, ...cur[j]!, ...cur[j]!, ...prev[j + 1]!, ...cur[j + 1]!);
            }
            prev = cur;
        }

        const H = s.head;
        const corner = (x: number, y: number, u: number, w: number): number[] => [...headPoint(s, h, x, y), u, w];
        const a = corner(H.x, H.y, 0, 0);
        const b = corner(H.x + H.w, H.y, 1, 0);
        const d = corner(H.x, H.y + H.h, 0, 1);
        const e = corner(H.x + H.w, H.y + H.h, 1, 1);
        const hv = [...a, ...b, ...d, ...d, ...b, ...e];

        const gap = ghost ? 0 : clamp((Math.hypot(s.ox, s.oy) - 22) / 14, 0, 4);
        if (gap > 0 && gl && uC && uP) {
            gl.uniform1f(uP, 1);
            gl.uniform3fv(uC, paper);
            const neckTipSlice = v.slice(48 * 10);
            for (let i = 0; i < 10; i += 1) {
                const q = i * 0.628;
                const dx = Math.cos(q) * gap;
                const dy = Math.sin(q) * gap;
                const offset = (arr: number[]): number[] =>
                    arr.map((val, idx) => (idx % 4 === 0 ? val + dx : idx % 4 === 1 ? val + dy : val));
                drawMesh(N.t, offset(neckTipSlice));
                drawMesh(H.t, offset(hv));
            }
            gl.uniform1f(uP, 0);
            gl.uniform3fv(uC, ink);
        }

        drawMesh(N.t, v);
        drawMesh(H.t, hv);
    }

    function drawBaseMesh(): void {
        const B = basePart;
        const nx = 36;
        const ny = 36;
        const v: number[] = [];
        const pt = (i: number, j: number): number[] => {
            const x = B.x + (B.w * i) / nx;
            const y = B.y + (B.h * j) / ny;
            return [...wave(x, y), i / nx, j / ny];
        };
        for (let j = 0; j < ny; j += 1) {
            for (let i = 0; i < nx; i += 1) {
                v.push(...pt(i, j), ...pt(i + 1, j), ...pt(i, j + 1), ...pt(i, j + 1), ...pt(i + 1, j), ...pt(i + 1, j + 1));
            }
        }
        drawMesh(B.t, v);
    }

    function strike(x: number, y: number): void {
        if (!bootDone) {
            bootDone = true;
            setBootPhase('ready');
        }
        const free = snakes
            .filter((s) => s.held === null && !s.atk)
            .sort((a, b) => Math.hypot(x - a.J[0], y - a.J[1]) - Math.hypot(x - b.J[0], y - b.J[1]));
        free.forEach((s, idx) => {
            if (idx < 3) {
                s.atk = { t: -idx * 0.13, x, y, sx: 0, sy: 0, started: false, bit: false };
                s.z = ++zTop;
            } else {
                s.watch = { x, y, t: 1 };
            }
        });
        marks.push({ x, y, t: 0, ring: true });
    }

    function stepPhysics(dt: number, nowMs: number): void {
        T += dt;
        marks = marks.filter((m) => (m.t += dt) < (m.ring ? 0.45 : 0.8));

        if (!bootDone && (!gl || texturesReady) && bootDurSec > 0) {
            bootElapsed += dt;
            const bootT = clamp(bootElapsed / bootDurSec, 0, 1);
            if (bootT >= 1) {
                bootDone = true;
                setBootPhase('ready');
                dragonPlayer.triggerBurst(
                    clamp((view.x + ART_CENTER_X * view.s) / cw, 0, 1),
                    clamp((view.y + ART_CENTER_Y * view.s) / ch, 0, 1),
                    16,
                );
            } else if (bootT >= 0.48 && doc.documentElement.dataset.medusaBoot === 'booting') {
                setBootPhase('revealing');
            }
        }

        for (const s of snakes) {
            let tx = 0;
            let ty = 0;
            let k = 60;
            let damp = 9;
            let aim: number | null = null;
            const a = s.atk;

            s.heat = Math.max(0, s.heat - dt * 1.5);

            if (s.held !== null) {
                const h = s.held;
                tx = h.ox;
                ty = h.oy;
                k = 420;
                damp = 34;
                s.heat = 0.6;
                if (Math.hypot(s.vx, s.vy) > 60) {
                    aim = Math.atan2(s.vy, s.vx);
                }
            } else if (a) {
                a.t += dt;
                if (a.t >= 0) {
                    s.heat = 1;
                    if (!a.started) {
                        a.started = true;
                        a.sx = s.ox;
                        a.sy = s.oy;
                    }
                    const dx = a.x - s.J[0];
                    const dy = a.y - s.J[1];
                    const midPt = s.path[20]!;
                    const dir = Math.atan2(a.y - midPt[1], a.x - midPt[0]);
                    aim = dir;
                    const gx = dx - Math.cos(dir) * REACH;
                    const gy = dy - Math.sin(dir) * REACH;
                    const bx = a.sx - Math.cos(dir) * 30;
                    const by = a.sy - Math.sin(dir) * 30;

                    if (a.t < 0.17) {
                        const q = smoothstep(a.t / 0.17);
                        s.ox = a.sx + (bx - a.sx) * q;
                        s.oy = a.sy + (by - a.sy) * q;
                    } else if (a.t < 0.31) {
                        const q = Math.pow((a.t - 0.17) / 0.14, 2);
                        s.ox = bx + (gx - bx) * q;
                        s.oy = by + (gy - by) * q;
                    } else if (a.t < 0.62) {
                        if (!a.bit) {
                            a.bit = true;
                            marks.push({ x: a.x, y: a.y, t: 0 });
                            dragonPlayer.triggerBurst(
                                clamp((a.x * view.s + view.x) / cw, 0, 1),
                                clamp((a.y * view.s + view.y) / ch, 0, 1),
                                12,
                            );
                            if (pendingNav) {
                                pendingNav.card.classList.add('is-struck');
                            }
                        }
                        const j = Math.sin(a.t * 80) * 3 * calm;
                        s.ox = gx - Math.sin(dir) * j;
                        s.oy = gy + Math.cos(dir) * j;
                    } else {
                        s.atk = null;
                        s.vx = -Math.cos(dir) * 200;
                        s.vy = -Math.sin(dir) * 200;
                    }
                    if (s.atk) {
                        s.vx = 0;
                        s.vy = 0;
                    }
                }
            } else {
                if (s.watch && (s.watch.t -= dt) > 0) {
                    aim = Math.atan2(s.watch.y - s.J[1] - s.oy, s.watch.x - s.J[0] - s.ox);
                }
                tx = Math.sin(T * 1.3 + s.phase) * 7 * calm;
                ty = Math.cos(T * 1.7 + s.phase * 2) * 6 * calm;
                if (mouse) {
                    const hx = s.J[0] + s.ox;
                    const hy = s.J[1] + s.oy;
                    const mdx = mouse[0] - hx;
                    const mdy = mouse[1] - hy;
                    const d = Math.hypot(mdx, mdy);
                    if (d > 18) {
                        // Minimalistic cursor sway: snakes gently follow cursor anywhere on screen without lunging
                        const reachFade = 1 / (1 + d / 440);
                        const q = Math.min(1, d / 80) * 8.5 * reachFade * calm;
                        tx += (mdx / d) * q;
                        ty += (mdy / d) * q;
                        aim = Math.atan2(mdy, mdx);
                    }
                }
            }

            if (!s.atk || s.atk.t < 0) {
                s.vx += ((tx - s.ox) * k - s.vx * damp) * dt;
                s.vy += ((ty - s.oy) * k - s.vy * damp) * dt;
                s.ox += s.vx * dt;
                s.oy += s.vy * dt;
            }
            updateCurve(s);

            const h = headXf(s);
            let want = h.bend * 0.7;
            let flip = false;
            if (aim !== null) {
                const c = Math.cos(aim);
                const cf = Math.cos(s.faceRad);
                flip = Math.abs(cf) > 0.35 && Math.abs(c) > 0.2 && c * cf < 0;
                want = wrapAngle(aim - s.faceRad);
                if (!s.atk && s.held === null) {
                    flip = false;
                    want = clamp(want, -0.26, 0.26);
                }
            } else {
                want += Math.sin(T * 2 + s.phase) * 0.07 * calm;
            }
            s.flip = flip;
            s.rot += wrapAngle(want - s.rot) * Math.min(1, dt * (s.atk ? 22 : 5.5));
        }

        if (pendingNav) {
            const elapsed = nowMs - pendingNav.startedAt;
            if (elapsed >= attackDurationMs * 0.65) {
                pendingNav.card.classList.add('is-struck');
            }
            if (elapsed >= attackDurationMs) {
                const { href } = pendingNav;
                pendingNav = null;
                navigate(href);
            }
        }
    }

    function renderFrame(): void {
        const sortedSnakes = [...snakes].sort((a, b) => a.z - b.z);
        const bootT = bootDone || bootDurSec <= 0 ? 1 : clamp(bootElapsed / bootDurSec, 0, 1);

        if (gl && texturesReady && uV && uC) {
            gl.viewport(0, 0, cv.width, cv.height);
            gl.clearColor(0, 0, 0, 0);
            gl.clear(gl.COLOR_BUFFER_BIT);
            if (uR) gl.uniform3fv(uR, tongueRgb);
            const sx = (2 * view.s) / cw;
            const sy = (-2 * view.s) / ch;
            const tx = (2 * view.x) / cw - 1;
            const ty = 1 - (2 * view.y) / ch;

            if (!bootDone) {
                const decay = (1 - bootT) * (1 - bootT);
                const splitPx = (4 + 22 * decay * Math.abs(Math.sin(bootElapsed * 44))) * (bootT < 0.25 ? 1.35 : 1);
                const splitNdc = (splitPx * 2) / cw;
                const dropFrame = bootT < 0.16 && Math.sin(bootElapsed * 75) > 0.72;

                // Chromatic cyan & dragon-red hologram tear passes behind Medusa while compiling
                if (uP) gl.uniform1f(uP, 1);
                gl.uniform4f(uV, sx, sy, tx - splitNdc, ty + (decay * 2.5 * Math.cos(bootElapsed * 38)) / ch);
                gl.uniform3f(uC, 0.13 * (0.45 + 0.5 * decay), 0.88 * (0.45 + 0.5 * decay), 0.98 * (0.45 + 0.5 * decay));
                drawBaseMesh();
                sortedSnakes.forEach((s) => drawSnakeMesh(s, true));

                gl.uniform4f(uV, sx, sy, tx + splitNdc, ty - (decay * 2.5 * Math.sin(bootElapsed * 41)) / ch);
                gl.uniform3f(uC, 0.94 * (0.45 + 0.5 * decay), 0.09, 0.14);
                drawBaseMesh();
                sortedSnakes.forEach((s) => drawSnakeMesh(s, true));

                if (!dropFrame) {
                    if (uP) gl.uniform1f(uP, 0);
                    gl.uniform4f(uV, sx, sy, tx, ty);
                    gl.uniform3fv(uC, ink);
                    drawBaseMesh();
                    sortedSnakes.forEach((s) => drawSnakeMesh(s));
                }
            } else {
                if (uP) gl.uniform1f(uP, 0);
                gl.uniform4f(uV, sx, sy, tx, ty);
                gl.uniform3fv(uC, ink);
                drawBaseMesh();
                sortedSnakes.forEach((s) => drawSnakeMesh(s));
            }
        }

        if (g2) {
            g2.setTransform(dpr, 0, 0, dpr, 0, 0);
            g2.clearRect(0, 0, cw, ch);

            if (!bootDone) {
                const decay = 1 - bootT;
                const boxLeft = view.x + 20 * view.s;
                const boxW = ART_FRAME_W * view.s;
                const boxTop = view.y + 16 * view.s;
                const boxH = ART_FRAME_H * view.s;
                const scanY = boxTop + boxH * bootT;

                // Sweeping cyberpunk lock scanline
                g2.fillStyle = `rgba(34, 211, 238, ${(0.55 * decay).toFixed(3)})`;
                g2.fillRect(boxLeft, scanY, boxW, 2);
                g2.fillStyle = `rgba(239, 24, 35, ${(0.42 * decay).toFixed(3)})`;
                g2.fillRect(boxLeft - 8, scanY - 4, boxW + 16, 1.5);

                // Quantized glitch bars flickering across Medusa during load
                for (let b = 0; b < 5; b += 1) {
                    const phase = Math.sin(bootElapsed * 47 + b * 2.13);
                    if (phase > 0.25) {
                        const gy = boxTop + ((Math.sin(b * 9.7 + Math.floor(bootElapsed * 24)) * 0.5 + 0.5) * boxH);
                        const gw = (0.28 + phase * 0.45) * boxW;
                        const gx = boxLeft + ((Math.cos(b * 5.3 + Math.floor(bootElapsed * 18)) * 0.5 + 0.5) * (boxW - gw));
                        g2.fillStyle = b % 2 === 0 ? `rgba(239, 24, 35, ${(0.28 * decay).toFixed(3)})` : `rgba(34, 211, 238, ${(0.24 * decay).toFixed(3)})`;
                        g2.fillRect(gx, gy, gw, 2 + (b % 3));
                    }
                }
            }
            for (const m of marks) {
                const x = m.x * view.s + view.x;
                const y = m.y * view.s + view.y;
                const life = m.ring ? 0.45 : 0.8;
                const q = m.t / life;
                g2.globalAlpha = Math.max(0, 1 - q);
                g2.strokeStyle = mark;
                g2.fillStyle = mark;
                g2.lineWidth = 2;
                if (m.ring) {
                    g2.beginPath();
                    g2.arc(x, y, 6 + q * 34, 0, Math.PI * 2);
                    g2.stroke();
                } else {
                    for (let i = 0; i < 5; i += 1) {
                        const a = i * 1.257 + m.x;
                        g2.beginPath();
                        g2.moveTo(x + Math.cos(a) * (8 + q * 8), y + Math.sin(a) * (8 + q * 8));
                        g2.lineTo(x + Math.cos(a) * (16 + q * 14), y + Math.sin(a) * (16 + q * 14));
                        g2.stroke();
                    }
                }
            }
            g2.globalAlpha = 1;
        }
    }

    // Pick which snake is under Medusa world position `(x, y)`
    function pickSnake(x: number, y: number, touch: boolean): { s: LiveSnake; u: number } | null {
        let best: { s: LiveSnake; u: number } | null = null;
        let bd = (touch ? 30 : 20) / view.s + 8;
        for (const s of snakes) {
            const h = headXf(s);
            const H = s.head;
            const c = headPoint(s, h, H.x + H.w / 2, H.y + H.h / 2);
            let d = Math.hypot(x - c[0], y - c[1]) - 14;
            if (d < bd) {
                bd = d;
                best = { s, u: 1 };
            }
            for (let k = 14; k < s.n; k += 1) {
                const pt = s.pts[k]!;
                d = Math.hypot(x - pt[0], y - pt[1]) - 6;
                if (d < bd) {
                    bd = d;
                    best = { s, u: k / (s.n - 1) };
                }
            }
        }
        return best;
    }

    // 2. Pointer dragging & tap-anywhere-to-strike handling
    const ptr = new Map<number, ActivePointer>();

    const isInteractiveTarget = (target: EventTarget | null): boolean => {
        if (!target || typeof (target as Element).closest !== 'function') return false;
        return Boolean((target as Element).closest('a, button, input, select, textarea, [role="button"]'));
    };

    const setHoverCursor = (cursor: string): void => {
        stageEl.style.cursor = cursor;
        if (doc.body) {
            doc.body.style.cursor = cursor;
        }
    };

    const onDocPointerDown = (e: PointerEvent): void => {
        if (e.button !== undefined && e.button !== 0 && e.pointerType !== 'touch') return;
        if (isInteractiveTarget(e.target)) return;

        const targetNode = e.target as Node | null;
        const insideStage = Boolean(targetNode && (e.target === stageEl || stageEl.contains(targetNode)));
        const [x, y] = toWorld(e.clientX, e.clientY);
        const hit = pickSnake(x, y, e.pointerType === 'touch');

        if (hit || insideStage) {
            e.preventDefault();
            try {
                stageEl.setPointerCapture?.(e.pointerId);
            } catch {
                /* ignore stub capture errors */
            }
        }

        const P: ActivePointer = {
            x,
            y,
            cx: e.clientX,
            cy: e.clientY,
            moved: false,
            at: performance.now(),
            hit,
        };
        if (hit && hit.s.held === null) {
            const s = hit.s;
            s.atk = null;
            s.z = ++zTop;
            P.o = [s.ox, s.oy];
            s.held = { ox: s.ox, oy: s.oy };
            P.s = s;
            stageEl.dataset.draggingSnake = String(s.i);
            setHoverCursor('grabbing');
        }
        ptr.set(e.pointerId, P);
    };

    const onPointerMove = (e: PointerEvent): void => {
        const w = toWorld(e.clientX, e.clientY);
        if (e.pointerType !== 'touch') {
            mouse = w;
            galaxyPlayer.setPointer(e.clientX / cw, e.clientY / ch);
            dragonPlayer.setPointer(e.clientX / cw, e.clientY / ch);
        }
        const P = ptr.get(e.pointerId);
        if (!P) {
            if (e.pointerType !== 'touch') {
                setHoverCursor(pickSnake(w[0], w[1], false) ? 'grab' : 'crosshair');
            }
            return;
        }
        if (Math.hypot(e.clientX - P.cx, e.clientY - P.cy) > 8) {
            P.moved = true;
        }
        if (P.s && P.s.held && P.hit && P.o && (P.moved || Math.hypot(w[0] - P.x, w[1] - P.y) > 2)) {
            const g = Math.max(0.15, weight(P.hit.u));
            P.s.held.ox = P.o[0] + (w[0] - P.x) / g;
            P.s.held.oy = P.o[1] + (w[1] - P.y) / g;
            setHoverCursor('grabbing');
        }
    };

    const onPointerUp = (e: PointerEvent, cancel: boolean): void => {
        const P = ptr.get(e.pointerId);
        if (!P) return;
        ptr.delete(e.pointerId);
        if (P.s) {
            P.s.held = null;
            delete stageEl.dataset.draggingSnake;
            setHoverCursor('crosshair');
        }
        if (!cancel && !P.moved && performance.now() - P.at < 450 && !pendingNav) {
            strike(P.x, P.y);
        }
        if (e.pointerType === 'touch') {
            mouse = null;
        }
    };

    const handlePointerUp = (e: PointerEvent): void => onPointerUp(e, false);
    const handlePointerCancel = (e: PointerEvent): void => onPointerUp(e, true);
    const handlePointerLeave = (): void => {
        if (ptr.size === 0) {
            mouse = null;
            galaxyPlayer.setPointer(null, null);
            dragonPlayer.setPointer(null, null);
        }
    };

    const onKeyDown = (e: KeyboardEvent): void => {
        if (e.code === 'Space') {
            const activeTag = (doc.activeElement?.tagName ?? '').toUpperCase();
            if (activeTag === 'A' || activeTag === 'BUTTON' || activeTag === 'INPUT') return;
            e.preventDefault();
            strike(100 + Math.random() * 360, 80 + Math.random() * 360);
        }
    };

    doc.addEventListener('pointerdown', onDocPointerDown);
    doc.documentElement?.addEventListener('pointerleave', handlePointerLeave);
    win?.addEventListener('pointermove', onPointerMove, { passive: true });
    win?.addEventListener('pointerup', handlePointerUp);
    win?.addEventListener('pointercancel', handlePointerCancel);
    win?.addEventListener('keydown', onKeyDown);
    win?.addEventListener('resize', syncViewport);

    const mediaQuery = win?.matchMedia?.('(prefers-color-scheme: dark)');
    mediaQuery?.addEventListener?.('change', syncColors);

    let themeObserver: MutationObserver | null = null;
    if (typeof MutationObserver !== 'undefined') {
        themeObserver = new MutationObserver(syncColors);
        themeObserver.observe(doc.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    }

    // 3. Right-side launcher card spotlight + multi-snake WebGL lunge attack on click
    const cards = [...doc.querySelectorAll<HTMLAnchorElement>('a.card[href]')];
    const cleanups: Array<() => void> = [];

    for (const card of cards) {
        const onCardMove = (e: PointerEvent): void => {
            const rect = card.getBoundingClientRect();
            const mx = rect.width > 0 ? ((e.clientX - rect.left) / rect.width) * 100 : 50;
            const my = rect.height > 0 ? ((e.clientY - rect.top) / rect.height) * 100 : 50;
            card.style.setProperty('--mx', `${mx.toFixed(1)}%`);
            card.style.setProperty('--my', `${my.toFixed(1)}%`);
        };
        const onCardClick = (e: MouseEvent): void => {
            const href = card.getAttribute('href');
            if (!href) return;
            if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
            if (reduced) return;

            e.preventDefault();
            if (pendingNav) return;

            const rect = card.getBoundingClientRect();
            const cx =
                e.clientX > 0 || e.clientY > 0
                    ? clamp(e.clientX, rect.left + 12, rect.right - 12)
                    : rect.left + rect.width * 0.5;
            const cy =
                e.clientX > 0 || e.clientY > 0
                    ? clamp(e.clientY, rect.top + 12, rect.bottom - 12)
                    : rect.top + rect.height * 0.5;

            card.dataset.striking = '1';
            const [wx, wy] = toWorld(cx, cy);
            pendingNav = { card, href, startedAt: performance.now() };
            strike(wx, wy);

            const leadSnake = snakes.find((s) => s.atk !== null);
            if (leadSnake) {
                stageEl.dataset.strikingSnake = String(leadSnake.i);
            }
        };

        const onCardEnter = (): void => {
            for (const entry of glitchStates) {
                if (card.contains(entry.el)) runTextGlitchBurst(entry, 7);
            }
        };
        card.addEventListener('pointerenter', onCardEnter, { passive: true });
        card.addEventListener('pointermove', onCardMove, { passive: true });
        card.addEventListener('click', onCardClick);
        cleanups.push(() => {
            card.removeEventListener('pointerenter', onCardEnter);
            card.removeEventListener('pointermove', onCardMove);
            card.removeEventListener('click', onCardClick);
        });
    }

    syncColors();
    syncViewport();
    stepPhysics(0.016, typeof performance !== 'undefined' ? performance.now() : 0);
    galaxyPlayer.step(0);
    dragonPlayer.step(0);

    const startLoop = (): void => {
        if (destroyed) return;
        lastTs = typeof performance !== 'undefined' ? performance.now() : 0;
        const tick = (nowMs: number): void => {
            if (destroyed) return;
            const dt = lastTs > 0 ? Math.min(0.033, Math.max(0, (nowMs - lastTs) / 1000)) : 0.016;
            lastTs = nowMs;
            stepPhysics(dt, nowMs);
            galaxyPlayer.step(dt);
            dragonPlayer.step(dt);
            renderFrame();
            if (typeof win?.requestAnimationFrame === 'function') {
                rafId = win.requestAnimationFrame(tick);
            }
        };
        if (typeof win?.requestAnimationFrame === 'function') {
            rafId = win.requestAnimationFrame(tick);
        }
    };

    if (gl) {
        void Promise.all([
            loadTex(basePart, buildBaseFaceRgba),
            ...snakes.flatMap((s) => [
                loadTex(s.neck, buildNeckRgba),
                loadTex(s.head, (srcRgba, w, h) =>
                    buildHeadTongueRgba(srcRgba, w, h, {
                        name: s.name,
                        faceRad: s.faceRad,
                        jx: s.J[0],
                        jy: s.J[1],
                        x: s.head.x,
                        y: s.head.y,
                        w: s.head.w,
                        h: s.head.h,
                    }),
                ),
            ]),
        ]).then(() => {
            if (destroyed) return;
            texturesReady = true;
            renderFrame();
            startLoop();
        });
    } else {
        // JSDOM / non-WebGL test fallback: still run physics & card-strike loop cleanly
        startLoop();
    }

    return {
        getSnakes() {
            return snakes.map((s) => {
                const tip = s.pts[s.n - 1] ?? s.J;
                return {
                    id: s.i,
                    state: s.held !== null ? 'dragging' : s.atk !== null ? 'attack' : 'idle',
                    headX: tip[0] * view.s + view.x,
                    headY: tip[1] * view.s + view.y,
                };
            });
        },
        destroy(): void {
            destroyed = true;
            if (rafId !== null && typeof win?.cancelAnimationFrame === 'function') {
                win.cancelAnimationFrame(rafId);
            }
            doc.removeEventListener('pointerdown', onDocPointerDown);
            doc.documentElement?.removeEventListener('pointerleave', handlePointerLeave);
            win?.removeEventListener('pointermove', onPointerMove);
            win?.removeEventListener('pointerup', handlePointerUp);
            win?.removeEventListener('pointercancel', handlePointerCancel);
            win?.removeEventListener('keydown', onKeyDown);
            win?.removeEventListener('resize', syncViewport);
            mediaQuery?.removeEventListener?.('change', syncColors);
            themeObserver?.disconnect();
            for (const off of cleanups) off();

            if (gl) {
                for (const t of allocatedTextures) gl.deleteTexture(t);
                if (glBuffer) gl.deleteBuffer(glBuffer);
                if (glProgram) gl.deleteProgram(glProgram);
            }
            for (const tid of glitchTimers) clearTimeout(tid);
            glitchTimers.clear();
            for (const entry of glitchStates) {
                entry.el.textContent = entry.original;
                entry.el.dataset.glitch = entry.original;
                delete entry.el.dataset.glitching;
            }
            quoteMarquee.destroy();
            quoteHost.remove();
            galaxyPlayer.destroy();
            dragonPlayer.destroy();
            galaxyCanvas.remove();
            dragonCanvas.remove();
            cv.remove();
            fx.remove();
            delete doc.documentElement.dataset.medusaBoot;
            delete stageEl.dataset.bootState;
            delete stageEl.dataset.draggingSnake;
            delete stageEl.dataset.strikingSnake;
            stageEl.style.cursor = '';
            if (doc.body) {
                doc.body.style.cursor = '';
            }
            stageEl.replaceChildren();
        },
    };
}
