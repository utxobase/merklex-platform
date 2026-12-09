export interface DockMagnifySettings {
    enabled: boolean;
    /** Peak magnification percentage: 100 (= 1.0x) through 200 (= 2.0x). */
    magnification: number;
    /** Gaussian wave aperture radius in pixels: 50 through 220. */
    size: number;
    /** Interpolation smoothness percentage: 10 (snappy) through 100 (velvet glide). */
    smoothness: number;
}

export type DockMagnifyTarget = Element & ElementCSSInlineStyle & { dataset: DOMStringMap };

export interface DockMagnifyOptions {
    axis: 'x' | 'y';
    items: () => HTMLElement[];
    targetOf?: (item: HTMLElement) => DockMagnifyTarget | null;
    /** Fraction of configured `(magnification - 1)` applied to items (default 1). */
    intensity?: number;
    /** CSS transform-origin for scaled target elements (default 'center'). */
    origin?: string;
    /** Perpendicular peak shift in px on direct hover (e.g. -3 lifts upward, +5 shifts right). */
    nudgePx?: number;
    /** Perpendicular axis along which nudgePx shifts (defaults to perpendicular to `axis`). */
    nudgeAxis?: 'x' | 'y';
    /** Elevate z-index on magnified items while active (default true). */
    liftZ?: boolean;
    /** Dynamic extra condition to suppress magnification (e.g. while dragging). */
    suppress?: () => boolean;
}

export interface DockMagnifyHandle {
    sync(): void;
    destroy(): void;
}

const STORAGE_KEY = 'vela-dock-magnify-v1';

export const DEFAULT_DOCK_MAGNIFY: DockMagnifySettings = {
    enabled: true,
    magnification: 145,
    size: 125,
    smoothness: 84,
};

function clamp(v: number, lo: number, hi: number): number {
    return Math.min(hi, Math.max(lo, v));
}

function sanitizeSettings(raw: Partial<DockMagnifySettings> | null | undefined): DockMagnifySettings {
    return {
        enabled: typeof raw?.enabled === 'boolean' ? raw.enabled : DEFAULT_DOCK_MAGNIFY.enabled,
        magnification:
            typeof raw?.magnification === 'number' && Number.isFinite(raw.magnification)
                ? Math.round(clamp(raw.magnification, 100, 200))
                : DEFAULT_DOCK_MAGNIFY.magnification,
        size:
            typeof raw?.size === 'number' && Number.isFinite(raw.size)
                ? Math.round(clamp(raw.size, 50, 220))
                : DEFAULT_DOCK_MAGNIFY.size,
        smoothness:
            typeof raw?.smoothness === 'number' && Number.isFinite(raw.smoothness)
                ? Math.round(clamp(raw.smoothness, 10, 100))
                : DEFAULT_DOCK_MAGNIFY.smoothness,
    };
}

function readStoredSettings(): DockMagnifySettings {
    try {
        if (typeof localStorage === 'undefined' || typeof localStorage.getItem !== 'function') {
            return { ...DEFAULT_DOCK_MAGNIFY };
        }
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return { ...DEFAULT_DOCK_MAGNIFY };
        return sanitizeSettings(JSON.parse(raw) as Partial<DockMagnifySettings>);
    } catch {
        return { ...DEFAULT_DOCK_MAGNIFY };
    }
}

interface DockMagnifyStore {
    currentSettings: DockMagnifySettings;
    listeners: Set<(next: DockMagnifySettings) => void>;
}

const STORE_KEY = Symbol.for('vela.dockMagnify.store.v1');

function getStore(): DockMagnifyStore {
    const g = globalThis as Record<symbol, DockMagnifyStore | undefined>;
    let store = g[STORE_KEY];
    if (!store) {
        store = {
            currentSettings: readStoredSettings(),
            listeners: new Set(),
        };
        g[STORE_KEY] = store;
    }
    return store;
}

/** Read the current Apple-style dock magnification settings. */
export function getDockMagnifySettings(): DockMagnifySettings {
    return { ...getStore().currentSettings };
}

/** Reload from localStorage (useful after workspace initialization or storage reset). */
export function reloadDockMagnifySettings(): DockMagnifySettings {
    const store = getStore();
    store.currentSettings = readStoredSettings();
    return { ...store.currentSettings };
}

/** Update and persist dock magnification settings, notifying all mounted surfaces live. */
export function setDockMagnifySettings(patch: Partial<DockMagnifySettings>): DockMagnifySettings {
    const store = getStore();
    const next = sanitizeSettings({ ...store.currentSettings, ...patch });
    store.currentSettings = next;
    try {
        if (typeof localStorage !== 'undefined' && typeof localStorage.setItem === 'function') {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
        }
    } catch {
        /* ignore storage quota errors */
    }
    for (const cb of store.listeners) cb({ ...next });
    return { ...next };
}

/** Reset dock magnification settings back to built-in defaults. */
export function resetDockMagnifySettings(): DockMagnifySettings {
    return setDockMagnifySettings({ ...DEFAULT_DOCK_MAGNIFY });
}

/** Subscribe to live dock magnification setting updates. */
export function subscribeDockMagnify(cb: (next: DockMagnifySettings) => void): () => void {
    const { listeners } = getStore();
    listeners.add(cb);
    return () => {
        listeners.delete(cb);
    };
}

interface ItemAnimState {
    factor: number;
}

/**
 * Attach smooth Gaussian dock-wave magnification to a toolbar, coins list, or marquee strip.
 * Uses GPU-only transforms on a delta-time exponential smoother so hovering never triggers layout reflows.
 */
export function attachDockMagnify(container: HTMLElement, opts: DockMagnifyOptions): DockMagnifyHandle {
    const states = new WeakMap<HTMLElement, ItemAnimState>();
    const touched = new Set<HTMLElement>();
    let rawPos: number | null = null;
    let smoothPos: number | null = null;
    let rafId: number | null = null;
    let lastMs = 0;
    let destroyed = false;

    const win = (): (Window & typeof globalThis) | null => container.ownerDocument.defaultView;

    const cancelFrame = (): void => {
        if (rafId != null) {
            win()?.cancelAnimationFrame(rafId);
            rafId = null;
        }
    };

    const clearTarget = (item: HTMLElement): void => {
        const target = opts.targetOf ? opts.targetOf(item) : item;
        if (target) {
            target.style.transform = '';
            target.style.transformOrigin = '';
            target.style.willChange = '';
            delete target.dataset.dockMag;
        }
        if (opts.liftZ !== false) item.style.zIndex = '';
        states.delete(item);
        touched.delete(item);
    };

    const clearAll = (): void => {
        rawPos = null;
        smoothPos = null;
        cancelFrame();
        for (const el of [...touched]) clearTarget(el);
        touched.clear();
    };

    const step = (dtSec: number): boolean => {
        const cfg = getStore().currentSettings;
        const dragging =
            !cfg.enabled ||
            cfg.magnification <= 100 ||
            Boolean(opts.suppress?.()) ||
            Boolean(container.querySelector('[data-dragging="1"]'));

        if (dragging) {
            rawPos = null;
            smoothPos = null;
        }

        // Map smoothness (10..100%) to exponential smoothing rate omega (48 -> 9.5 rad/s).
        const tSmooth = clamp((cfg.smoothness - 10) / 90, 0, 1);
        const omegaScale = 48 - tSmooth * 38.5;
        const omegaCursor = omegaScale * 1.65;
        const scaleAlpha = 1 - Math.exp(-omegaScale * dtSec);
        const cursorAlpha = 1 - Math.exp(-omegaCursor * dtSec);

        if (rawPos !== null) {
            smoothPos = smoothPos === null ? rawPos : smoothPos + (rawPos - smoothPos) * cursorAlpha;
        } else {
            smoothPos = null;
        }

        const list = opts.items();
        const itemSet = new Set(list);
        for (const prev of [...touched]) {
            if (!itemSet.has(prev)) clearTarget(prev);
        }

        const spread = Math.max(40, cfg.size) * 0.44;
        const denom = 2 * spread * spread;
        const peakGain = ((cfg.magnification - 100) / 100) * (opts.intensity ?? 1);
        const nudgePx = opts.nudgePx ?? 0;
        const nudgeAxis = opts.nudgeAxis ?? (opts.axis === 'x' ? 'y' : 'x');
        const origin = opts.origin ?? 'center';
        const liftZ = opts.liftZ !== false;

        let keepRunning = rawPos !== null;

        for (const item of list) {
            let st = states.get(item);
            let targetFactor = 0;

            if (smoothPos !== null && !dragging && peakGain > 0) {
                const rect = item.getBoundingClientRect();
                if (rect.width > 0 || rect.height > 0) {
                    const center = opts.axis === 'x' ? rect.left + rect.width / 2 : rect.top + rect.height / 2;
                    const d = center - smoothPos;
                    targetFactor = Math.exp(-(d * d) / denom);
                }
            }

            if (!st && targetFactor <= 0.001) continue;
            if (!st) {
                st = { factor: 0 };
                states.set(item, st);
            }

            st.factor += (targetFactor - st.factor) * scaleAlpha;
            if (Math.abs(targetFactor - st.factor) > 0.002) {
                keepRunning = true;
            }

            if (st.factor <= 0.002 && targetFactor === 0) {
                clearTarget(item);
                continue;
            }

            touched.add(item);
            if (st.factor > 0.002) keepRunning = true;

            const target = opts.targetOf ? opts.targetOf(item) : item;
            if (!target) continue;

            const scale = 1 + peakGain * st.factor;
            const nudge = nudgePx * st.factor;
            const tx = nudgeAxis === 'x' ? nudge : 0;
            const ty = nudgeAxis === 'y' ? nudge : 0;

            target.dataset.dockMag = '1';
            target.style.transformOrigin = origin;
            target.style.willChange = 'transform';
            target.style.transform =
                nudge !== 0
                    ? `translate3d(${tx.toFixed(2)}px, ${ty.toFixed(2)}px, 0) scale(${scale.toFixed(4)})`
                    : `scale(${scale.toFixed(4)})`;

            if (liftZ) {
                item.style.zIndex = String(1 + Math.round(st.factor * 20));
            }
        }

        return keepRunning;
    };

    const scheduleLoop = (): void => {
        if (destroyed || rafId != null) return;
        const w = win();
        if (!w || typeof w.requestAnimationFrame !== 'function') {
            step(0.05);
            return;
        }
        lastMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
        const tick = (now: number): void => {
            rafId = null;
            if (destroyed) return;
            const dt = clamp((now - lastMs) / 1000, 0.001, 0.05);
            lastMs = now;
            if (step(dt)) {
                rafId = w.requestAnimationFrame(tick);
            }
        };
        rafId = w.requestAnimationFrame(tick);
    };

    const onPointerMove = (e: Event): void => {
        const cfg = getStore().currentSettings;
        if (destroyed || !cfg.enabled || cfg.magnification <= 100) return;
        const pe = e as PointerEvent;
        if (pe.pointerType === 'touch') return;
        const nextPos = opts.axis === 'x' ? pe.clientX : pe.clientY;
        if (!Number.isFinite(nextPos)) return;
        rawPos = nextPos;
        step(0.016);
        scheduleLoop();
    };

    const onPointerLeave = (): void => {
        if (destroyed) return;
        rawPos = null;
        scheduleLoop();
    };

    container.addEventListener('pointerenter', onPointerMove, { passive: true });
    container.addEventListener('pointermove', onPointerMove, { passive: true });
    container.addEventListener('pointerleave', onPointerLeave, { passive: true });
    container.addEventListener('pointercancel', onPointerLeave, { passive: true });

    const unsub = subscribeDockMagnify((next) => {
        if (!next.enabled || next.magnification <= 100) {
            clearAll();
        } else if (rawPos !== null) {
            step(0.016);
            scheduleLoop();
        }
    });

    return {
        sync(): void {
            const cfg = getStore().currentSettings;
            if (!cfg.enabled || cfg.magnification <= 100) clearAll();
            else if (rawPos !== null) {
                step(0.016);
                scheduleLoop();
            }
        },
        destroy(): void {
            destroyed = true;
            unsub();
            container.removeEventListener('pointerenter', onPointerMove);
            container.removeEventListener('pointermove', onPointerMove);
            container.removeEventListener('pointerleave', onPointerLeave);
            container.removeEventListener('pointercancel', onPointerLeave);
            clearAll();
        },
    };
}
