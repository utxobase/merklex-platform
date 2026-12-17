// Customizable right-to-left scrolling quote marquee shared between the landing/playground
// hero and the chart workspace canvas chrome, editable live via Canvas settings.

export interface QuoteMarqueeSettings {
    enabled: boolean;
    quote: string;
}

export interface QuoteMarqueeHandle {
    getElement(): HTMLElement;
    refresh(): void;
    destroy(): void;
}

export interface MountQuoteMarqueeOptions {
    className?: string;
    variant?: 'hero' | 'workspace';
}

export const QUOTE_MARQUEE_STORAGE_KEY = 'vela.quoteMarquee';
export const QUOTE_MARQUEE_CHANGE_EVENT = 'vela:quote-marquee-change';
export const DEFAULT_QUOTE_MARQUEE_TEXT =
    'DISCIPLINE BEATS IMPULSE ◆ RISK FIRST, ALPHA FOLLOWS ◆ PATIENCE PAYS THE BOLD';

const QM_STYLE_ID = 'vela-quote-marquee-style';
let memoryFallback: QuoteMarqueeSettings | null = null;

function resolveWin(win?: Window | null): Window | null {
    if (win) return win;
    return typeof window !== 'undefined' ? window : null;
}

function readStorage(win: Window | null): Storage | null {
    try {
        const ls = win?.localStorage;
        return ls && typeof ls.getItem === 'function' && typeof ls.setItem === 'function' ? ls : null;
    } catch {
        return null;
    }
}

/** Read the persisted quote marquee settings, falling back to safe defaults. */
export function getQuoteMarqueeSettings(win?: Window | null): QuoteMarqueeSettings {
    const targetWin = resolveWin(win);
    try {
        const storage = readStorage(targetWin);
        if (!storage) {
            return memoryFallback ?? { enabled: true, quote: DEFAULT_QUOTE_MARQUEE_TEXT };
        }
        const raw = storage.getItem(QUOTE_MARQUEE_STORAGE_KEY);
        if (!raw) {
            return { enabled: true, quote: DEFAULT_QUOTE_MARQUEE_TEXT };
        }
        const parsed = JSON.parse(raw) as Partial<QuoteMarqueeSettings>;
        return {
            enabled: parsed.enabled !== false,
            quote: typeof parsed.quote === 'string' ? parsed.quote : DEFAULT_QUOTE_MARQUEE_TEXT,
        };
    } catch {
        return memoryFallback ?? { enabled: true, quote: DEFAULT_QUOTE_MARQUEE_TEXT };
    }
}

/** Persist partial updates to the quote marquee settings and broadcast live updates. */
export function setQuoteMarqueeSettings(
    patch: Partial<QuoteMarqueeSettings>,
    win?: Window | null,
): QuoteMarqueeSettings {
    const targetWin = resolveWin(win);
    const current = getQuoteMarqueeSettings(targetWin);
    const next: QuoteMarqueeSettings = {
        enabled: patch.enabled !== undefined ? Boolean(patch.enabled) : current.enabled,
        quote: patch.quote !== undefined ? patch.quote : current.quote,
    };
    memoryFallback = next;
    try {
        readStorage(targetWin)?.setItem(QUOTE_MARQUEE_STORAGE_KEY, JSON.stringify(next));
    } catch {
        /* ignore restricted storage environments */
    }
    try {
        if (targetWin && typeof CustomEvent === 'function') {
            targetWin.dispatchEvent(new CustomEvent(QUOTE_MARQUEE_CHANGE_EVENT, { detail: next }));
        }
    } catch {
        /* ignore stub window dispatch */
    }
    return next;
}

function ensureMarqueeStyles(doc: Document): void {
    if (doc.getElementById(QM_STYLE_ID)) return;
    const style = doc.createElement('style');
    style.id = QM_STYLE_ID;
    style.textContent = `
.vela-qm {
    position: relative;
    width: 100%;
    overflow: hidden;
    display: flex;
    align-items: center;
    height: 28px;
    border-top: 1px solid var(--vela-border-faint, rgba(255, 255, 255, 0.08));
    background: var(--vela-surface-overlay, rgba(7, 9, 14, 0.72));
    backdrop-filter: blur(10px);
    color: var(--vela-fg-muted, #b4bed4);
    font-family: ui-monospace, 'SF Mono', Menlo, Consolas, monospace;
    font-size: 11px;
    letter-spacing: 0.14em;
    text-transform: uppercase;
    user-select: none;
    mask-image: linear-gradient(90deg, transparent, #000 5%, #000 95%, transparent);
    -webkit-mask-image: linear-gradient(90deg, transparent, #000 5%, #000 95%, transparent);
}
.vela-qm[hidden] {
    display: none;
}
.vela-qm[data-variant='workspace'] {
    height: 24px;
    font-size: 10.5px;
    border-top: 1px solid var(--vela-border-faint, rgba(255, 255, 255, 0.06));
    background: var(--vela-bg-elevated, var(--vela-surface-base, rgba(12, 14, 20, 0.85)));
}
.vela-qm-track {
    display: flex;
    align-items: center;
    width: max-content;
    will-change: transform;
    animation: vela-qm-slide var(--_vela-qm-dur, 26s) linear infinite;
}
.vela-qm:hover .vela-qm-track {
    animation-play-state: paused;
}
.vela-qm-group {
    display: flex;
    align-items: center;
    flex: none;
    white-space: nowrap;
}
.vela-qm-item {
    display: inline-flex;
    align-items: center;
    gap: 18px;
    padding-inline-end: 28px;
}
.vela-qm-bullet {
    color: #ef1823;
    text-shadow: 0 0 8px rgba(239, 24, 35, 0.65);
    font-size: 9px;
}
.vela-qm-text {
    text-shadow: 0 0 10px rgba(34, 211, 238, 0.25);
}
@keyframes vela-qm-slide {
    0% {
        transform: translate3d(0, 0, 0);
    }
    100% {
        transform: translate3d(-50%, 0, 0);
    }
}
@media (prefers-reduced-motion: reduce) {
    .vela-qm-track {
        animation: none;
    }
}
`;
    (doc.head ?? doc.documentElement).appendChild(style);
}

/**
 * Mount a seamless right-to-left sliding quote marquee inside `host`, kept live in sync
 * with Canvas settings (`vela.quoteMarquee`).
 */
export function mountQuoteMarquee(
    host: HTMLElement,
    doc: Document,
    opts?: MountQuoteMarqueeOptions,
): QuoteMarqueeHandle {
    ensureMarqueeStyles(doc);
    const win = doc.defaultView;

    const root = doc.createElement('div');
    root.className = opts?.className ? `vela-qm ${opts.className}` : 'vela-qm';
    root.dataset.variant = opts?.variant ?? 'hero';
    root.setAttribute('role', 'region');
    root.setAttribute('aria-label', 'Quote marquee');

    const track = doc.createElement('div');
    track.className = 'vela-qm-track';
    root.appendChild(track);
    host.appendChild(root);

    const buildGroup = (text: string, duplicate: boolean): HTMLElement => {
        const group = doc.createElement('div');
        group.className = 'vela-qm-group';
        if (duplicate) group.setAttribute('aria-hidden', 'true');
        for (let i = 0; i < 3; i += 1) {
            const item = doc.createElement('span');
            item.className = 'vela-qm-item';
            const bullet = doc.createElement('span');
            bullet.className = 'vela-qm-bullet';
            bullet.setAttribute('aria-hidden', 'true');
            bullet.textContent = '◆';
            const label = doc.createElement('span');
            label.className = 'vela-qm-text';
            label.textContent = text;
            item.append(bullet, label);
            group.appendChild(item);
        }
        return group;
    };

    const render = (): void => {
        const settings = getQuoteMarqueeSettings(win);
        const text = settings.quote.trim();
        const visible = settings.enabled && text.length > 0;
        root.hidden = !visible;
        root.dataset.quote = text;
        if (!visible) {
            track.replaceChildren();
            return;
        }
        const durSec = Math.min(48, Math.max(18, Math.round(text.length * 0.36 + 12)));
        root.style.setProperty('--_vela-qm-dur', `${durSec}s`);
        track.replaceChildren(buildGroup(text, false), buildGroup(text, true));
    };

    const onUpdate = (): void => render();
    const onStorage = (e: StorageEvent): void => {
        if (e.key === null || e.key === QUOTE_MARQUEE_STORAGE_KEY) {
            render();
        }
    };

    win?.addEventListener(QUOTE_MARQUEE_CHANGE_EVENT, onUpdate);
    win?.addEventListener('storage', onStorage);
    render();

    return {
        getElement: () => root,
        refresh: render,
        destroy(): void {
            win?.removeEventListener(QUOTE_MARQUEE_CHANGE_EVENT, onUpdate);
            win?.removeEventListener('storage', onStorage);
            root.remove();
        },
    };
}
