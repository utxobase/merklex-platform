// @vitest-environment jsdom
// The watermark's "Replay" line: shown only while replaying, under its own toggle,
// independent of the symbol line's toggle.
import { describe, it, expect } from 'vitest';
import { Watermark } from '../src/widget/watermark';
import { sanitizeState } from '../src/state/document';

// jsdom ships no CSS.escape; the kit's style injection needs it for its id lookup.
(globalThis as { CSS?: unknown }).CSS ??= { escape: (v: string) => v };

function make() {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const wm = new Watermark(host, 'BTCUSDT', '60');
    wm.setLoading(false);
    const line = wm.el.querySelector<HTMLElement>('.vela-watermark-replay')!;
    const symbol = wm.el.firstElementChild as HTMLElement;
    const shown = (): boolean => wm.el.style.display !== 'none';
    return { wm, line, symbol, shown };
}

describe('Watermark replay line', () => {
    it('shows "Replay" under the stacked bottom-left symbol mark only while replaying', () => {
        const { wm, line, symbol, shown } = make();
        expect(symbol.querySelector('.vela-watermark-kicker')?.textContent).toBe('BITCOIN');
        expect(symbol.querySelector('.vela-watermark-sym')?.textContent).toBe('BTCUSDT');
        expect(symbol.querySelector('.vela-watermark-tf')?.textContent?.trim()).toBe('1h');
        expect(line.textContent).toBe('Replay');
        expect(line.querySelector('.vela-icon svg')).not.toBeNull();
        expect(line.hidden).toBe(true);
        wm.setReplaying(true);
        expect(line.hidden).toBe(false);
        expect(shown()).toBe(true);
        wm.setReplaying(false);
        expect(line.hidden).toBe(true);
    });

    it('its toggle hides it, and it stands alone when the symbol line is off', () => {
        const { wm, line, symbol, shown } = make();
        wm.setReplaying(true);
        wm.setReplayVisible(false);
        expect(line.hidden).toBe(true);
        wm.setReplayVisible(true);
        wm.setVisible(false);
        expect(symbol.hidden).toBe(true);
        expect(line.hidden).toBe(false);
        expect(shown()).toBe(true);
        wm.setReplaying(false);
        expect(shown()).toBe(false); // nothing left to show
    });

    it('applies custom watermark position, opacity, and size and sanitizes persisted state', () => {
        const { wm } = make();
        wm.setPosition('center');
        wm.setOpacity(0.25);
        wm.setSize('lg');
        expect(wm.el.dataset.position).toBe('center');
        expect(wm.el.style.opacity).toBe('0.25');
        expect(wm.el.style.fontSize).toBe('49px');

        const state = sanitizeState({
            version: 1,
            layout: '1',
            charts: [{
                id: 'c1',
                watermarkPosition: 'top-right',
                watermarkOpacity: 0.18,
                watermarkSize: 'sm',
            }],
        });
        expect(state?.charts[0]?.watermarkPosition).toBe('top-right');
        expect(state?.charts[0]?.watermarkOpacity).toBe(0.18);
        expect(state?.charts[0]?.watermarkSize).toBe('sm');
    });
});
