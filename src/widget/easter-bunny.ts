// Easter Bunny easter egg: right-toolbar bunny icon toggle that plays the animated Merklex
// bunny hop badge and showers calm floating pastel eggs and hopping bunny silhouettes across
// the terminal. Controlled by Settings -> Canvas -> Easter eggs -> Easter Bunny.
import { iconMarkup, registerIcon } from '@luxalgo/vela-ui/icons';
import { msg } from '../core/i18n/message';
import { startBunnyStartupOverlay, type BunnyStartupHandle } from '../renderers/native/chrome/BunnyStartupOverlay';
import { getEasterBunnyEnabled, subscribeEasterBunny } from '../ui/easterBunnyPrefs';
import { registerWidgetAction, type WidgetContext } from './contributions';

const TEXT = {
    label: msg('widget.easterBunny.label', 'Easter Bunny'),
} as const;

export const EASTER_BUNNY_ACTION_ID = 'easterBunny';

export interface EasterBunnyOptions {
    /** Explicit sidebar placement order (defaults to `106`, right beside Christmas Snow). */
    order?: number;
}

interface FloatingEgg {
    kind: 'egg' | 'bunny';
    x: number;
    y: number;
    size: number;
    speedY: number;
    driftX: number;
    swayAmp: number;
    swayFreq: number;
    phase: number;
    tilt: number;
    alpha: number;
    color: string;
}

interface EasterBunnyController {
    enabled: boolean;
    setEnabled(next: boolean): void;
    destroy(): void;
}

const controllers = new WeakMap<HTMLElement, EasterBunnyController>();
let registeredOpts: EasterBunnyOptions | null = null;

const EGG_PALETTE = [
    'rgba(239, 24, 35, 0.72)', // palette-exempt: ruby Merklex bunny accent
    'rgba(244, 114, 182, 0.68)', // palette-exempt: soft pastel pink Easter egg
    'rgba(167, 139, 250, 0.68)', // palette-exempt: soft pastel lavender Easter egg
    'rgba(52, 211, 153, 0.66)', // palette-exempt: soft pastel mint Easter egg
    'rgba(251, 191, 36, 0.68)', // palette-exempt: soft pastel gold Easter egg
    'rgba(96, 165, 250, 0.68)', // palette-exempt: soft pastel sky Easter egg
] as const;

function registerEasterBunnyIcon(): void {
    if (!iconMarkup('easter-bunny')) {
        registerIcon(
            'easter-bunny',
            '<svg viewBox="0 0 16 16" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"><path d="M5.6 6.8C4.8 4.4 4.4 2.2 5.4 1.6c.9-.5 1.9 1.6 2.2 4.3"/><path d="M10.4 6.8c.8-2.4 1.2-4.6.2-5.2-.9-.5-1.9 1.6-2.2 4.3"/><path d="M4.2 10.2c0-2.1 1.7-3.6 3.8-3.6s3.8 1.5 3.8 3.6c0 2.2-1.7 3.7-3.8 3.7s-3.8-1.5-3.8-3.7Z"/><circle cx="6.6" cy="10" r="0.85" fill="currentColor" stroke="none"/><circle cx="9.6" cy="10" r="0.7" fill="currentColor" stroke="none"/><path d="M7.4 11.7c.4.3.8.3 1.2 0"/></svg>',
        );
    }
}

registerEasterBunnyIcon();

function makeParticle(w: number, h: number, randomY: boolean): FloatingEgg {
    const isBunny = Math.random() < 0.28;
    const size = isBunny ? 7 + Math.random() * 5 : 4.5 + Math.random() * 4;
    const depth = (size - 4.5) / 7.5;
    return {
        kind: isBunny ? 'bunny' : 'egg',
        x: Math.random() * Math.max(w, 1),
        y: randomY ? Math.random() * Math.max(h, 1) : -14 - Math.random() * 24,
        size,
        speedY: 22 + depth * 22 + Math.random() * 8,
        driftX: (Math.random() - 0.5) * 12,
        swayAmp: 10 + Math.random() * 14,
        swayFreq: 0.6 + Math.random() * 0.7,
        phase: Math.random() * Math.PI * 2,
        tilt: (Math.random() - 0.5) * 0.35,
        alpha: 0.45 + depth * 0.4,
        color: EGG_PALETTE[Math.floor(Math.random() * EGG_PALETTE.length)]!,
    };
}

function drawEgg(ctx: CanvasRenderingContext2D, p: FloatingEgg, elapsedSec: number): void {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.tilt + Math.sin(elapsedSec * 1.4 + p.phase) * 0.14);
    ctx.globalAlpha = p.alpha;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.ellipse(0, 0, p.size * 0.72, p.size, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-p.size * 0.62, 0);
    ctx.lineTo(p.size * 0.62, 0);
    ctx.stroke();
    ctx.restore();
}

function drawMiniBunny(ctx: CanvasRenderingContext2D, p: FloatingEgg, elapsedSec: number): void {
    const hop = Math.abs(Math.sin(elapsedSec * 3.1 + p.phase)) * 4;
    const s = p.size / 10;
    ctx.save();
    ctx.translate(p.x, p.y - hop);
    ctx.scale(s, s);
    ctx.globalAlpha = p.alpha;
    ctx.fillStyle = 'rgba(245, 246, 250, 0.90)';
    // Left and right ears
    ctx.beginPath();
    ctx.ellipse(-3, -6.5, 1.8, 5, -0.15, 0, Math.PI * 2);
    ctx.ellipse(3, -6.5, 1.8, 5, 0.15, 0, Math.PI * 2);
    ctx.fill();
    // Head
    ctx.beginPath();
    ctx.arc(0, 0, 5.2, 0, Math.PI * 2);
    ctx.fill();
    // Red Merklex crown accent
    ctx.fillStyle = 'rgba(239, 24, 35, 0.85)'; // palette-exempt: bunny mascot crown accent
    ctx.beginPath();
    ctx.moveTo(-3.2, -10.5);
    ctx.lineTo(-1.8, -14.2);
    ctx.lineTo(0, -11.5);
    ctx.lineTo(1.8, -14.2);
    ctx.lineTo(3.2, -10.5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
}

function createEasterBunnyController(host: HTMLElement): EasterBunnyController {
    let enabled = false;
    let canvas: HTMLCanvasElement | null = null;
    let ctx: CanvasRenderingContext2D | null = null;
    let badgeHandle: BunnyStartupHandle | null = null;
    let rafId: number | null = null;
    let ro: ResizeObserver | null = null;
    let particles: FloatingEgg[] = [];
    let width = 800;
    let height = 600;
    let dpr = 1;
    let lastTs = 0;
    let elapsedSec = 0;

    const doc = host.ownerDocument;
    const win = doc.defaultView;

    const resize = (): void => {
        if (!canvas) return;
        const rect = typeof host.getBoundingClientRect === 'function' ? host.getBoundingClientRect() : null;
        width = rect && rect.width > 0 ? rect.width : (win?.innerWidth ?? 1024);
        height = rect && rect.height > 0 ? rect.height : (win?.innerHeight ?? 768);
        dpr = Math.min(win?.devicePixelRatio || 1, 2);
        canvas.width = Math.max(1, Math.round(width * dpr));
        canvas.height = Math.max(1, Math.round(height * dpr));
        const targetCount = Math.max(14, Math.min(40, Math.round((width * height) / 42000)));
        if (particles.length < targetCount) {
            while (particles.length < targetCount) particles.push(makeParticle(width, height, true));
        } else if (particles.length > targetCount) {
            particles.length = targetCount;
        }
    };

    const paintFrame = (dtSec: number): void => {
        if (!ctx || !canvas) return;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, width, height);
        elapsedSec += dtSec;

        for (let i = 0; i < particles.length; i += 1) {
            const p = particles[i]!;
            p.y += p.speedY * dtSec;
            p.x += (p.driftX + Math.sin(elapsedSec * p.swayFreq + p.phase) * p.swayAmp) * dtSec;

            if (p.x < -16) p.x = width + 12;
            else if (p.x > width + 16) p.x = -12;
            if (p.y > height + 18) {
                particles[i] = makeParticle(width, height, false);
                continue;
            }
            if (p.kind === 'bunny') drawMiniBunny(ctx, p, elapsedSec);
            else drawEgg(ctx, p, elapsedSec);
        }
    };

    const tick = (ts: number): void => {
        if (!enabled || !canvas) return;
        const dt = lastTs > 0 ? Math.min(0.08, Math.max(0.001, (ts - lastTs) / 1000)) : 0.016;
        lastTs = ts;
        paintFrame(dt);
        if (typeof win?.requestAnimationFrame === 'function') {
            rafId = win.requestAnimationFrame(tick);
        }
    };

    const start = (): void => {
        if (!canvas) {
            canvas = doc.createElement('canvas');
            canvas.className = 'vela-easter-bunny';
            canvas.setAttribute('aria-hidden', 'true');
            Object.assign(canvas.style, {
                position: 'absolute',
                inset: '0',
                width: '100%',
                height: '100%',
                pointerEvents: 'none',
                zIndex: '44',
            });
            host.appendChild(canvas);
            try {
                ctx = canvas.getContext('2d');
            } catch {
                ctx = null;
            }
            resize();
            if (typeof ResizeObserver !== 'undefined') {
                ro = new ResizeObserver(resize);
                ro.observe(host);
            }
        }
        badgeHandle?.destroy();
        badgeHandle = startBunnyStartupOverlay(host);

        const reduced = win?.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches ?? false;
        if (reduced) {
            paintFrame(0);
            return;
        }
        lastTs = 0;
        if (typeof win?.requestAnimationFrame === 'function') {
            rafId = win.requestAnimationFrame(tick);
        } else {
            paintFrame(0.016);
        }
    };

    const stop = (): void => {
        badgeHandle?.destroy();
        badgeHandle = null;
        if (rafId !== null && typeof win?.cancelAnimationFrame === 'function') {
            win.cancelAnimationFrame(rafId);
        }
        rafId = null;
        ro?.disconnect();
        ro = null;
        canvas?.remove();
        canvas = null;
        ctx = null;
        particles = [];
    };

    return {
        get enabled(): boolean {
            return enabled;
        },
        setEnabled(next: boolean): void {
            if (enabled === next) return;
            enabled = next;
            if (enabled) start();
            else stop();
        },
        destroy(): void {
            enabled = false;
            stop();
            controllers.delete(host);
        },
    };
}

function ensureController(host: HTMLElement): EasterBunnyController {
    let ctl = controllers.get(host);
    if (!ctl) {
        ctl = createEasterBunnyController(host);
        controllers.set(host, ctl);
    }
    return ctl;
}

/**
 * Bind the Easter Bunny controller lifecycle to a workspace host when `registerEasterBunny()`
 * is active, cancelling cleanly on teardown or when disabled in Settings.
 */
export function mountEasterBunnyIfRegistered(host: HTMLElement): () => void {
    if (!registeredOpts) return () => undefined;
    const ctl = ensureController(host);
    const unsub = subscribeEasterBunny((enabled) => {
        if (!enabled) ctl.setEnabled(false);
    });
    return () => {
        unsub();
        ctl.destroy();
    };
}

/** Register the right-toolbar Easter Bunny easter egg toggle button and animation overlay. */
export function registerEasterBunny(opts: EasterBunnyOptions = {}): () => void {
    registerEasterBunnyIcon();
    const prevOpts = registeredOpts;
    registeredOpts = opts;

    const unregister = registerWidgetAction({
        id: EASTER_BUNNY_ACTION_ID,
        target: 'sidebar',
        label: TEXT.label,
        icon: 'easter-bunny',
        order: opts.order ?? 106,
        when: () => getEasterBunnyEnabled(),
        active: (ctx: WidgetContext) => ensureController(ctx.host).enabled,
        run: (ctx: WidgetContext) => {
            if (!getEasterBunnyEnabled()) return;
            const ctl = ensureController(ctx.host);
            ctl.setEnabled(!ctl.enabled);
            ctx.sidebar.refresh();
        },
    });

    return () => {
        unregister();
        if (registeredOpts === opts) registeredOpts = prevOpts;
    };
}
