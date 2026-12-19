// Alternating Medusa logo animation button (`registerMedusaDraw`) for the right sidebar:
// triggers cube-dissolve and smooth stroke-drawing reveals one by one across clicks.
import { iconMarkup, registerIcon } from '@luxalgo/vela-ui/icons';
import { msg } from '../core/i18n/message';
import { startMedusaAlternatingOverlay, type MedusaOverlayHandle } from '../renderers/native/chrome/MedusaStartupOverlay';
import { registerWidgetAction, type WidgetContext } from './contributions';

const TEXT = {
    label: msg('widget.medusaDraw.label', 'Medusa logo animation'),
} as const;

export const MEDUSA_DRAW_ACTION_ID = 'medusaDraw';

export interface MedusaDrawOptions {
    /** Explicit sidebar placement order (defaults to `102`, right beside Playground and seasonal eggs). */
    order?: number;
    /** Optional animation duration override in milliseconds (useful in tests). */
    durationMs?: number;
}

interface MedusaDrawController {
    readonly active: boolean;
    toggle(onStateChange: () => void, i18n?: WidgetContext['i18n']): void;
    destroy(): void;
}

const controllers = new WeakMap<HTMLElement, MedusaDrawController>();
let registeredOpts: MedusaDrawOptions | null = null;

function registerMedusaDrawIcon(): void {
    if (!iconMarkup('medusa-draw')) {
        registerIcon(
            'medusa-draw',
            '<svg viewBox="0 0 16 16" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round"><circle cx="7.4" cy="7.4" r="5.2" stroke-dasharray="22 7"/><path d="M5.6 5.2C6.4 3.4 8.6 3.2 9.4 4.8c.5.9 0 2-1.1 2.2M4.3 8.2c.2-1.8 1.4-2.8 3.1-2.8 1.6 0 2.5 1.1 2.5 2.4 0 1.4-1.2 2.4-2.5 2.8"/><path d="M10.4 10.6 13.8 14M12.3 14h1.7v-1.7"/></svg>',
        );
    }
}

registerMedusaDrawIcon();

function createMedusaDrawController(host: HTMLElement, durationMs?: number): MedusaDrawController {
    let overlay: MedusaOverlayHandle | null = null;
    let active = false;

    const stop = (): void => {
        overlay?.destroy();
        overlay = null;
        active = false;
    };

    return {
        get active(): boolean {
            return active;
        },
        toggle(onStateChange: () => void, i18n?: WidgetContext['i18n']): void {
            if (active) {
                stop();
                onStateChange();
                return;
            }
            overlay?.destroy();
            active = true;
            overlay = startMedusaAlternatingOverlay(host, {
                channel: 'medusa-toolbar',
                ...(i18n ? { i18n } : {}),
                ...(durationMs !== undefined ? { durationMs } : {}),
                onDone: () => {
                    overlay = null;
                    active = false;
                    onStateChange();
                },
            });
            onStateChange();
        },
        destroy(): void {
            stop();
            controllers.delete(host);
        },
    };
}

function ensureController(host: HTMLElement): MedusaDrawController {
    let ctl = controllers.get(host);
    if (!ctl) {
        ctl = createMedusaDrawController(host, registeredOpts?.durationMs);
        controllers.set(host, ctl);
    }
    return ctl;
}

/**
 * Bind the Medusa Draw controller lifecycle to a workspace host when `registerMedusaDraw()`
 * is active, cancelling cleanly when the workspace tears down.
 */
export function mountMedusaDrawIfRegistered(host: HTMLElement): () => void {
    if (!registeredOpts) return () => undefined;
    const ctl = ensureController(host);
    return () => {
        ctl.destroy();
    };
}

/** Register the right-toolbar button that pops up the smooth stroke-drawing Medusa logo animation. */
export function registerMedusaDraw(opts: MedusaDrawOptions = {}): () => void {
    registerMedusaDrawIcon();
    const prevOpts = registeredOpts;
    registeredOpts = opts;

    const unregister = registerWidgetAction({
        id: MEDUSA_DRAW_ACTION_ID,
        target: 'sidebar',
        label: TEXT.label,
        icon: 'medusa-draw',
        order: opts.order ?? 102,
        active: (ctx: WidgetContext) => ensureController(ctx.host).active,
        run: (ctx: WidgetContext) => {
            ensureController(ctx.host).toggle(() => ctx.sidebar.refresh(), ctx.i18n);
        },
    });

    return () => {
        unregister();
        if (registeredOpts === opts) registeredOpts = prevOpts;
    };
}
