// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it } from 'vitest';

(globalThis as { CSS?: unknown }).CSS ??= { escape: (v: string) => v };
(globalThis as { ResizeObserver?: unknown }).ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
};

import { VelaWorkspace } from '../src/workspace/VelaWorkspace';

beforeAll(() => {
    Element.prototype.animate ??= (() => ({ cancel() {}, finish() {}, addEventListener() {} })) as unknown as Element['animate'];
});

const disposers: Array<() => void> = [];
afterEach(() => {
    for (const off of disposers.splice(0)) off();
    document.body.replaceChildren();
});

describe('Topbar overflow clipping and mini scroll arrows', () => {
    it('shows mini scroll arrows only when overflowing and glides smoothly horizontally across the track', async () => {
        const host = document.createElement('div');
        document.body.append(host);
        const ws = new VelaWorkspace(host, {
            layout: '1',
            layoutMode: 'desktop',
            sidebar: true,
        });
        disposers.push(() => ws.destroy());

        const root = host.querySelector<HTMLElement>('.vela-workspace')!;
        const topbar = root.querySelector<HTMLElement>('.vela-widget-topbar')!;
        const prev = topbar.querySelector<HTMLButtonElement>('.vela-topbar-scroll[data-dir="prev"]')!;
        const next = topbar.querySelector<HTMLButtonElement>('.vela-topbar-scroll[data-dir="next"]')!;

        expect(prev).not.toBeNull();
        expect(next).not.toBeNull();
        expect(prev.hidden).toBe(true);
        expect(next.hidden).toBe(true);

        // Simulate narrow viewport overflow on topbar (scrollWidth > clientWidth)
        let scrollLeftVal = 0;
        Object.defineProperty(topbar, 'clientWidth', { configurable: true, get: () => 360 });
        Object.defineProperty(topbar, 'scrollWidth', { configurable: true, get: () => 860 });
        Object.defineProperty(topbar, 'scrollLeft', {
            configurable: true,
            get: () => scrollLeftVal,
            set: (v: number) => {
                scrollLeftVal = Math.max(0, Math.min(500, v));
            },
        });

        topbar.dispatchEvent(new Event('scroll'));
        expect(prev.hidden).toBe(true);
        expect(next.hidden).toBe(false);

        const settleGlide = (): Promise<void> => new Promise((r) => setTimeout(r, 480));

        // Click right mini arrow -> smoothly interpolates across frames rather than snapping synchronously
        next.click();
        await new Promise((r) => setTimeout(r, 32));
        expect(scrollLeftVal).toBeGreaterThan(0);
        expect(scrollLeftVal).toBeLessThan(198); // smoothly mid-flight!
        await settleGlide();
        expect(scrollLeftVal).toBeGreaterThan(180);
        expect(prev.hidden).toBe(false);

        // Slide all the way to the right edge -> right arrow hides
        next.click();
        next.click();
        await settleGlide();
        expect(scrollLeftVal).toBe(500);
        expect(next.hidden).toBe(true);

        // Click left mini arrow -> smoothly slides back left
        prev.click();
        await settleGlide();
        expect(scrollLeftVal).toBeLessThan(500);
        expect(next.hidden).toBe(false);
    }, 15_000);
});
