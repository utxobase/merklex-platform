// Holiday Christmas snow easter egg: right-toolbar snowflake toggle that showers gentle
// animated snowflakes across the entire terminal, automatically enabled from December 1
// through December 31 each year and manually toggleable anytime.
import { iconMarkup, registerIcon } from '@luxalgo/vela-ui/icons';
import { msg } from '../core/i18n/message';
import { registerWidgetAction, type WidgetContext } from './contributions';

const TEXT = {
    label: msg('widget.christmasSnow.label', 'Christmas Snow'),
} as const;

export const CHRISTMAS_SNOW_ACTION_ID = 'christmasSnow';

export interface ChristmasSnowOptions {
    /** Explicit sidebar placement order (defaults to `105`). */
    order?: number;
    /** Optional clock provider for determining December seasonality (defaults to `() => new Date()`). */
    now?: () => Date;
}

interface SnowflakeParticle {
    x: number;
    y: number;
    radius: number;
    speedY: number;
    driftX: number;
    swayAmp: number;
    swayFreq: number;
    phase: number;
    alpha: number;
    crystalline: boolean;
}

interface SnowController {
    enabled: boolean;
    setEnabled(next: boolean): void;
    destroy(): void;
}

const controllers = new WeakMap<HTMLElement, SnowController>();
let registeredOpts: ChristmasSnowOptions | null = null;

function registerSnowflakeIcon(): void {
    if (!iconMarkup('snowflake')) {
        registerIcon(
            'snowflake',
            '<svg viewBox="0 0 16 16" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round"><path d="M8 1.5v13"/><path d="M2.37 4.75 13.63 11.25"/><path d="M13.63 4.75 2.37 11.25"/><path d="M6.4 3.1 8 4.4 9.6 3.1"/><path d="M6.4 12.9 8 11.6 9.6 12.9"/><path d="M4.2 4.35 4.35 6.4 2.75 7.05"/><path d="M11.8 11.65 11.65 9.6 13.25 8.95"/><path d="M11.8 4.35 11.65 6.4 13.25 7.05"/><path d="M4.2 11.65 4.35 9.6 2.75 8.95"/></svg>',
        );
    }
}

registerSnowflakeIcon();

/** True from December 1st through December 31st (local calendar month === 11). */
export function isChristmasSeason(date: Date = new Date()): boolean {
    return date.getMonth() === 11;
}

function makeParticle(w: number, h: number, randomY: boolean): SnowflakeParticle {
    const r = 1.35 + Math.random() * 2.35;
    // Larger foreground flakes drift slightly faster for subtle depth at a calm pace.
    const depth = (r - 1.35) / 2.35;
    return {
        x: Math.random() * Math.max(w, 1),
        y: randomY ? Math.random() * Math.max(h, 1) : -6 - Math.random() * 20,
        radius: r,
        speedY: 24 + depth * 28 + Math.random() * 8,
        driftX: (Math.random() - 0.5) * 10,
        swayAmp: 8 + Math.random() * 14,
        swayFreq: 0.5 + Math.random() * 0.7,
        phase: Math.random() * Math.PI * 2,
        alpha: 0.42 + depth * 0.43,
        crystalline: r > 2.95,
    };
}

function drawCrystal(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, alpha: number): void {
    const arm = r * 1.45;
    ctx.save();
    ctx.translate(x, y);
    ctx.strokeStyle = `rgba(226, 242, 255, ${alpha.toFixed(2)})`;
    ctx.lineWidth = 1;
    for (let i = 0; i < 3; i += 1) {
        const angle = (Math.PI / 3) * i;
        const dx = Math.cos(angle) * arm;
        const dy = Math.sin(angle) * arm;
        ctx.beginPath();
        ctx.moveTo(-dx, -dy);
        ctx.lineTo(dx, dy);
        ctx.stroke();
    }
    ctx.restore();
}

function createSnowController(host: HTMLElement, initialEnabled: boolean): SnowController {
    let enabled = initialEnabled;
    let canvas: HTMLCanvasElement | null = null;
    let ctx: CanvasRenderingContext2D | null = null;
    let rafId: number | null = null;
    let ro: ResizeObserver | null = null;
    let particles: SnowflakeParticle[] = [];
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
        const targetCount = Math.max(24, Math.min(72, Math.round((width * height) / 24000)));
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

            if (p.x < -10) p.x = width + 8;
            else if (p.x > width + 10) p.x = -8;
            if (p.y > height + 10) {
                particles[i] = makeParticle(width, height, false);
                continue;
            }

            if (p.crystalline) {
                drawCrystal(ctx, p.x, p.y, p.radius, p.alpha);
            } else {
                ctx.fillStyle = `rgba(240, 248, 255, ${p.alpha.toFixed(2)})`;
                ctx.beginPath();
                ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
                ctx.fill();
            }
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
        if (canvas) return;
        canvas = doc.createElement('canvas');
        canvas.className = 'vela-christmas-snow';
        canvas.setAttribute('aria-hidden', 'true');
        Object.assign(canvas.style, {
            position: 'absolute',
            inset: '0',
            width: '100%',
            height: '100%',
            pointerEvents: 'none',
            zIndex: '45',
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

    if (enabled) start();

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

function ensureController(host: HTMLElement, opts?: ChristmasSnowOptions | null): SnowController {
    let ctl = controllers.get(host);
    if (!ctl) {
        const nowFn = opts?.now ?? registeredOpts?.now ?? (() => new Date());
        ctl = createSnowController(host, isChristmasSeason(nowFn()));
        controllers.set(host, ctl);
    }
    return ctl;
}

/**
 * Mount the automatic Christmas snow overlay when `registerChristmasSnow()` is active and
 * the current date falls within December 1st–31st. Returns a disposer for workspace teardown.
 */
export function mountChristmasSnowIfRegistered(host: HTMLElement): () => void {
    if (!registeredOpts) return () => undefined;
    const ctl = ensureController(host, registeredOpts);
    return () => ctl.destroy();
}

/** Register the right-toolbar Snowflake Christmas easter egg button and snow overlay. */
export function registerChristmasSnow(opts: ChristmasSnowOptions = {}): () => void {
    registerSnowflakeIcon();
    const prevOpts = registeredOpts;
    registeredOpts = opts;

    const unregister = registerWidgetAction({
        id: CHRISTMAS_SNOW_ACTION_ID,
        target: 'sidebar',
        label: TEXT.label,
        icon: 'snowflake',
        order: opts.order ?? 105,
        active: (ctx: WidgetContext) => {
            const ctl = ensureController(ctx.host, opts);
            return ctl.enabled;
        },
        run: (ctx: WidgetContext) => {
            const ctl = ensureController(ctx.host, opts);
            ctl.setEnabled(!ctl.enabled);
            ctx.sidebar.refresh();
        },
    });

    return () => {
        unregister();
        if (registeredOpts === opts) registeredOpts = prevOpts;
    };
}
