import { createBunnyEmblemSvg } from './vela-logos';

export interface BunnyStartupHandle {
    destroy(): void;
}

const STARTUP_DURATION_MS = 1320;
const REDUCED_DURATION_MS = 260;

/**
 * Play a short, pointer-transparent bunny mascot startup emblem when a chart mounts, then
 * tear it down automatically so it never blocks interaction or screenshots.
 */
export function startBunnyStartupOverlay(host: HTMLElement): BunnyStartupHandle {
    const doc = host.ownerDocument;
    const reduced = doc.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches ?? false;
    const duration = reduced ? REDUCED_DURATION_MS : STARTUP_DURATION_MS;

    const root = doc.createElement('div');
    root.className = 'vela-bunny-startup';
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

    const badge = doc.createElement('div');
    badge.className = 'vela-bunny-badge';
    Object.assign(badge.style, {
        width: '92px',
        height: '92px',
        padding: '10px',
        boxSizing: 'border-box',
        borderRadius: '24px',
        background: '#0b0c10', // palette-exempt: dark squircle backing for mascot contrast
        color: '#f5f6fa', // palette-exempt: crisp mascot silhouette ink on startup badge
        border: '1px solid rgba(239, 24, 35, 0.42)', // palette-exempt: bunny startup rim glow
        boxShadow: '0 14px 36px rgba(0, 0, 0, 0.52), 0 0 28px rgba(239, 24, 35, 0.20)', // palette-exempt: bunny startup halo
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        pointerEvents: 'none',
    });
    badge.innerHTML = createBunnyEmblemSvg();
    root.appendChild(badge);
    host.appendChild(root);

    const animations: Animation[] = [];
    const animateIfSupported = (target: Element | null, keyframes: Keyframe[], options: KeyframeAnimationOptions): void => {
        if (!target || typeof (target as HTMLElement).animate !== 'function') return;
        animations.push((target as HTMLElement).animate(keyframes, options));
    };

    if (reduced) {
        animateIfSupported(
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
        animateIfSupported(
            badge,
            [
                { opacity: 0, transform: 'translateY(16px) scale(0.72)', offset: 0 },
                { opacity: 1, transform: 'translateY(-6px) scale(1.06)', offset: 0.22 },
                { opacity: 1, transform: 'translateY(0) scale(1)', offset: 0.34 },
                { opacity: 1, transform: 'translateY(0) scale(1)', offset: 0.74 },
                { opacity: 0, transform: 'translateY(-8px) scale(0.9)', offset: 1 },
            ],
            { duration, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'forwards' },
        );
        animateIfSupported(
            badge.querySelector('.vela-bunny-body'),
            [
                { transform: 'translateY(9px) scale(0.92, 0.86)', offset: 0 },
                { transform: 'translateY(-5px) scale(0.98, 1.05)', offset: 0.38 },
                { transform: 'translateY(0) scale(1, 1)', offset: 0.65 },
                { transform: 'translateY(0) scale(1, 1)', offset: 1 },
            ],
            { duration: 680, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'forwards' },
        );
        animateIfSupported(
            badge.querySelector('.vela-bunny-crown'),
            [
                { opacity: 0, transform: 'translateY(-14px) rotate(-18deg) scale(0.42)', offset: 0 },
                { opacity: 1, transform: 'translateY(1px) rotate(6deg) scale(1.12)', offset: 0.58 },
                { opacity: 1, transform: 'translateY(0) rotate(0deg) scale(1)', offset: 1 },
            ],
            { duration: 540, delay: 110, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'both' },
        );
        animateIfSupported(
            badge.querySelector('.vela-bunny-orbit'),
            [
                { opacity: 0, transform: 'rotate(-36deg) scale(0.62)', offset: 0 },
                { opacity: 1, transform: 'rotate(8deg) scale(1.06)', offset: 0.62 },
                { opacity: 1, transform: 'rotate(0deg) scale(1)', offset: 1 },
            ],
            { duration: 640, delay: 70, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'both' },
        );
    }

    let timer: ReturnType<typeof setTimeout> | null = setTimeout(() => {
        timer = null;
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
                    // ignore environments with partial Web Animations stubs
                }
            }
            root.remove();
        },
    };
}
