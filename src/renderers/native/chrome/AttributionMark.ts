// The in-chart ATTRIBUTION mark — Merklex "M" at the bottom-left of the plot,
// completing its wordmark ("erklex") on hover and linking to the project. Rendered by DEFAULT on every
// chart. Per the NOTICE file, products may disable it (`renderer.set('attribution', false)`)
// ONLY if they display an equivalent visible attribution elsewhere in their UI, which the
// same file also allows them to restyle or reposition to fit their design.

import { msg } from '../../../core/i18n/message';
import { textOf } from '../../../core/i18n/text';
import type { Translator } from '../../../core/i18n/types';
import { isDarkColor } from '../../../core/color';
import { VELA_LETTERS_SVG, VELA_MARK_SVG } from './vela-logos';
import { css } from '@luxalgo/vela-ui/css';
import { t } from '@luxalgo/vela-ui/t';


/** Where the mark links — the canonical project page. */
export const ATTRIBUTION_URL = 'https://merklex.io';

const STYLE_ID = 'vela-attribution-styles';
const CSS = css`@layer vela.chrome {

.vela-attribution {
    text-decoration: none;
    display: flex;
    align-items: center;
    /* No gutter: the V is the wordmark's first letter, and the letters' viewBox starts
       where the V's ends, so the kit's own letter spacing comes with them. */
    gap: 4px;
}
.vela-attribution .vela-attr-symbol {
    flex: none;
    display: block;
    line-height: 0;
}
.vela-attribution .vela-attr-symbol svg {
    height: 28px;
    width: auto;
    display: block;
    filter: drop-shadow(0 1px 2px var(--vela-attr-shadow, rgba(0,0,0,0.45)));
    transition: transform ${t.dur.med} ${t.ease};
}
.vela-attribution .vela-attr-wordmark {
    max-width: 0;
    overflow: hidden;
    opacity: 0;
    display: flex;
    align-items: center;
    /* Same height and baseline as the V (one viewBox height), so no vertical offset. */
    transform: translateX(-8px);
    transition: max-width 0.3s ease, opacity 0.25s ease, transform 0.3s ease;
    flex: none;
}
.vela-attribution .vela-attr-wordmark svg {
    height: 24px;
    width: auto;
    display: block;
    filter: drop-shadow(0 1px 2px var(--vela-attr-shadow, rgba(0,0,0,0.45)));
}
.vela-attribution:hover .vela-attr-symbol svg {
    transform: scale(1.14) rotate(-4deg);
}
.vela-attribution:hover .vela-attr-wordmark {
    max-width: 240px;
    opacity: 1;
    transform: translateX(0);
}
/* Tablet / iPad: slightly tighter so the mark fits medium viewports cleanly. */
@media (width <= 1024px) {
    .vela-attribution .vela-attr-symbol svg { height: 24px; }
    .vela-attribution .vela-attr-wordmark svg { height: 21px; }
    .vela-attribution:hover .vela-attr-wordmark { max-width: 200px; }
}
/* Mobile: compact proportions keyed on both narrow viewports and container layout mode
   (the workspace grid-wide mark lives outside individual renderers on the shell root). */
@media (width <= 640px) {
    .vela-attribution { gap: 3px; }
    .vela-attribution .vela-attr-symbol svg { height: 19px; }
    .vela-attribution .vela-attr-wordmark { transform: translateX(-6px); }
    .vela-attribution .vela-attr-wordmark svg { height: 18px; }
    .vela-attribution:hover .vela-attr-wordmark { max-width: 160px; transform: translateX(0); }
}
[data-vela-layout='mobile'] .vela-attribution,
[data-layout='mobile'] .vela-attribution { gap: 3px; }
[data-vela-layout='mobile'] .vela-attribution .vela-attr-symbol svg,
[data-layout='mobile'] .vela-attribution .vela-attr-symbol svg { height: 19px; }
[data-vela-layout='mobile'] .vela-attribution .vela-attr-wordmark,
[data-layout='mobile'] .vela-attribution .vela-attr-wordmark { transform: translateX(-6px); }
[data-vela-layout='mobile'] .vela-attribution .vela-attr-wordmark svg,
[data-layout='mobile'] .vela-attribution .vela-attr-wordmark svg { height: 18px; }
[data-vela-layout='mobile'] .vela-attribution:hover .vela-attr-wordmark,
[data-layout='mobile'] .vela-attribution:hover .vela-attr-wordmark { max-width: 160px; transform: translateX(0); }

}`;

function ensureStyles(doc: Document): void {
    let s = doc.getElementById(STYLE_ID) as HTMLStyleElement | null;
    if (!s) {
        s = doc.createElement('style');
        s.id = STYLE_ID;
        doc.head.appendChild(s);
    }
    s.textContent = CSS;
}

/**
 * Ink for the attribution SVGs — a hard two-way switch on the plot background, never a
 * mid-tone: the logomark is brand artwork, so it stays either fully white or fully black.
 */
export function attributionMarkColor(background: string): string {
    return isDarkColor(background) ? '#ffffff' : '#000000';
}

/**
 * Ink + lift for one plot background (call after any theme / `layout.background` change).
 * The shadow flips with the ink: a black mark under a black shadow reads as unswitched mud.
 */
export function applyAttributionMarkTheme(el: HTMLElement, background: string): void {
    const dark = isDarkColor(background);
    el.style.color = dark ? '#ffffff' : '#000000';
    el.style.setProperty('--vela-attr-shadow', dark ? 'rgba(0,0,0,0.45)' : 'rgba(255,255,255,0.55)');
}

/**
 * Build a HOST-supplied mark for the same corner. The string is inserted as HTML inside a
 * positioned wrapper, so plain text renders as plain text and markup renders as markup —
 * it is DEVELOPER-supplied branding, never a place to pass user input through. The
 * wrapper carries no link and no theming of its own beyond the ink color, so the content
 * looks exactly as its author wrote it.
 */
export function createCustomMark(doc: Document, html: string, background: string): HTMLElement {
    const el = doc.createElement('div');
    el.className = 'vela-attribution-custom';
    Object.assign(el.style, {
        position: 'absolute',
        zIndex: '6',
        pointerEvents: 'auto',
        display: 'flex',
        alignItems: 'center',
        lineHeight: '1',
    });
    el.style.color = attributionMarkColor(background);
    el.innerHTML = html;
    // A mark visible on screen belongs in the PNG export too — the renderer rasterizes
    // every `data-vela-screenshot` overlay (a hidden mark is skipped by the rasterizer).
    el.dataset.velaScreenshot = '1';
    return el;
}

/** The mark's tooltip; Merklex's name is never translated. */
const ATTRIBUTION_LABEL = msg('chart.attribution', 'Charting by Merklex');

/** Re-read the built-in mark's tooltip in `i18n`'s language; a host's own mark keeps its words. */
export function relabelAttributionMark(el: HTMLElement, i18n?: Translator | null): void {
    if (!el.classList.contains('vela-attribution')) return;
    const label = textOf(i18n, ATTRIBUTION_LABEL);
    el.title = label;
    el.setAttribute('aria-label', label);
}

/** Build the mark element (clickable control triggering the easter egg; the caller owns positioning). */
export function createAttributionMark(
    doc: Document,
    background: string,
    i18n?: Translator | null,
    onActivate?: () => void,
): HTMLAnchorElement {
    ensureStyles(doc);
    const a = doc.createElement('a');
    a.className = 'vela-attribution';
    a.setAttribute('role', 'button');
    a.setAttribute('tabindex', '0');
    const label = textOf(i18n, ATTRIBUTION_LABEL);
    a.title = label;
    a.setAttribute('aria-label', label);
    Object.assign(a.style, {
        position: 'absolute',
        zIndex: '6',
        pointerEvents: 'auto',
        cursor: 'pointer',
    });
    applyAttributionMarkTheme(a, background);
    // Same screenshot opt-in as the custom mark: the attribution the NOTICE file asks
    // hosts to keep visible must survive into exported PNGs as well.
    a.dataset.velaScreenshot = '1';
    const symbol = doc.createElement('span');
    symbol.className = 'vela-attr-symbol';
    symbol.setAttribute('aria-hidden', 'true');
    symbol.innerHTML = VELA_MARK_SVG;
    const wordmark = doc.createElement('span');
    wordmark.className = 'vela-attr-wordmark';
    wordmark.innerHTML = VELA_LETTERS_SVG;
    a.append(symbol, wordmark);
    if (typeof a.addEventListener === 'function') {
        a.addEventListener('mouseenter', () => {
            if (typeof symbol.animate === 'function') {
                symbol.animate(
                    [
                        { transform: 'scale(1) rotate(0deg)' },
                        { transform: 'scale(1.22) rotate(-8deg)' },
                        { transform: 'scale(1.12) rotate(5deg)' },
                        { transform: 'scale(1.14) rotate(-3deg)' },
                    ],
                    { duration: 420, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
                );
            }
        });
        a.addEventListener('click', (e: Event) => {
            e.preventDefault();
            e.stopPropagation();
            onActivate?.();
        });
        a.addEventListener('keydown', (e: KeyboardEvent) => {
            if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                e.stopPropagation();
                onActivate?.();
            }
        });
    }
    return a;
}
