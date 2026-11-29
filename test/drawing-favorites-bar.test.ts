// @vitest-environment jsdom
// Targeted tests for the left drawing toolbar star button and movable floating favorites bar.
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

const live: VelaWorkspace[] = [];
afterEach(() => {
    for (const ws of live.splice(0)) ws.destroy();
    document.body.innerHTML = '';
    document.head.innerHTML = '';
});

function mountWorkspace(): { host: HTMLElement; ws: VelaWorkspace } {
    const host = document.createElement('div');
    document.body.append(host);
    const ws = new VelaWorkspace(host, { layout: '1', layoutMode: 'desktop', sidebar: true });
    live.push(ws);
    return { host, ws };
}

describe('floating drawing favorites bar', () => {
    it('toggles open from the left toolbar star button and renders favorited tools', () => {
        const { host, ws } = mountWorkspace();
        const starBtn = host.querySelector<HTMLButtonElement>('.vela-dtb-fav-toggle');
        expect(starBtn).not.toBeNull();
        expect(starBtn!.getAttribute('aria-pressed')).toBe('false');
        expect(document.body.querySelector('.vela-dtb-favbar')).toBeNull();

        // Opening with no favorites shows the empty hint, portaled to body for page-wide placement.
        starBtn!.click();
        const bar = document.body.querySelector<HTMLElement>('.vela-dtb-favbar');
        expect(bar).not.toBeNull();
        expect(bar!.parentElement).toBe(document.body);
        expect(starBtn!.getAttribute('aria-pressed')).toBe('true');
        expect(bar!.querySelector('.vela-dtb-favbar-empty')).not.toBeNull();

        // Starring tools populates the floating bar live, and clicking a tool arms it.
        ws.cell('c1')!.chart.drawings.setFavorites(['trendline', 'hline']);
        const toolBtns = [...bar!.querySelectorAll<HTMLButtonElement>('.vela-dtb-favbar-btn')];
        expect(toolBtns).toHaveLength(2);
        expect(bar!.querySelector('.vela-dtb-favbar-empty')).toBeNull();

        toolBtns[0]!.click();
        expect(ws.cell('c1')!.chart.drawings.getTool()).toBe('trendline');
        expect(toolBtns[0]!.dataset.active).toBe('1');
        expect(toolBtns[1]!.dataset.active).toBe('');

        // Left toolbar and floating favorites bar icons match right sidebar (26px); topbar stays 20px.
        const leftIconSpan = host.querySelector<HTMLElement>('.vela-dtb-btn .vela-dtb-hit > span');
        const favIconSpan = toolBtns[0]!.querySelector<HTMLElement>(':scope > span');
        const topIcon = host.querySelector<HTMLElement>('.vela-widget-topbar .vela-icon');
        const sideIcon = host.querySelector<HTMLElement>('.vela-sidebar-btn .vela-icon');
        const css = [...document.head.querySelectorAll('style')].map((s) => s.textContent ?? '').join('\n');
        expect(leftIconSpan?.style.width).toBe('26px');
        expect(leftIconSpan?.style.height).toBe('26px');
        expect(favIconSpan?.style.width).toBe('26px');
        expect(favIconSpan?.style.height).toBe('26px');
        expect(topIcon).not.toBeNull();
        expect(sideIcon).not.toBeNull();
        expect(sideIcon!.querySelector('svg')?.getAttribute('width')).toBe('1em');
        expect(css).toContain('.vela-widget-topbar .vela-icon');
        expect(css).toMatch(/\.vela-widget-topbar \.vela-icon\s*\{[^}]*font-size:\s*20px;\s*width:\s*20px;\s*height:\s*20px;/);
        expect(css).toMatch(/\.vela-sidebar-btn \.vela-icon\s*\{[^}]*width:\s*26px;\s*height:\s*26px;/);

        // Closing via the floating bar close button hides it and resets the star toggle.
        bar!.querySelector<HTMLButtonElement>('.vela-dtb-favbar-close')!.click();
        expect(document.body.querySelector('.vela-dtb-favbar')).toBeNull();
        expect(starBtn!.getAttribute('aria-pressed')).toBe('false');
    });

    it('drags anywhere on the page outside the chart grid and remembers its position across toggles', () => {
        const { host, ws } = mountWorkspace();
        ws.cell('c1')!.chart.drawings.setFavorites(['trendline']);
        const gridEl = host.querySelector<HTMLElement>('.vela-ws-grid')!;
        // Small grid box in the middle of a larger page viewport (1024x768 in jsdom).
        gridEl.getBoundingClientRect = () => ({ left: 100, top: 80, right: 500, bottom: 380, width: 400, height: 300, x: 100, y: 80, toJSON: () => ({}) });

        const starBtn = host.querySelector<HTMLButtonElement>('.vela-dtb-fav-toggle')!;
        starBtn.click();

        const bar = document.body.querySelector<HTMLElement>('.vela-dtb-favbar')!;
        expect(bar.style.left).toBe('112px');
        expect(bar.style.top).toBe('92px');
        bar.getBoundingClientRect = () => ({ left: 112, top: 92, right: 212, bottom: 128, width: 100, height: 36, x: 112, y: 92, toJSON: () => ({}) });

        const makePtr = (type: string, clientX: number, clientY: number) =>
            Object.assign(new Event(type, { bubbles: true, cancelable: true }), { button: 0, pointerId: 1, clientX, clientY });

        // Drag from the bar surface well outside the grid (over topbar / right side of page).
        bar.dispatchEvent(makePtr('pointerdown', 120, 100));
        bar.dispatchEvent(makePtr('pointermove', 820, 40));
        bar.dispatchEvent(makePtr('pointerup', 820, 40));

        expect(bar.style.left).toBe('812px');
        expect(bar.style.top).toBe('32px');

        // Re-opening restores the dragged viewport position.
        starBtn.click();
        expect(document.body.querySelector('.vela-dtb-favbar')).toBeNull();
        starBtn.click();
        const reopened = document.body.querySelector<HTMLElement>('.vela-dtb-favbar')!;
        expect(reopened.style.left).toBe('812px');
        expect(reopened.style.top).toBe('32px');
    });

    it('reorders favorited drawing tools when dragged inside the floating bar and persists order', () => {
        const { host, ws } = mountWorkspace();
        const chart = ws.cell('c1')!.chart;
        chart.drawings.setFavorites(['trendline', 'hline', 'vline']);

        const starBtn = host.querySelector<HTMLButtonElement>('.vela-dtb-fav-toggle')!;
        starBtn.click();

        const bar = document.body.querySelector<HTMLElement>('.vela-dtb-favbar')!;
        const initialBtns = [...bar.querySelectorAll<HTMLButtonElement>('.vela-dtb-favbar-btn')];
        expect(initialBtns.map((b) => b.dataset.toolType)).toEqual(['trendline', 'hline', 'vline']);

        // Provide explicit button rects so slot centers match browser layout (32px stride).
        initialBtns.forEach((btn, idx) => {
            btn.getBoundingClientRect = () => ({
                left: 20 + idx * 32,
                top: 12,
                right: 48 + idx * 32,
                bottom: 40,
                width: 28,
                height: 28,
                x: 20 + idx * 32,
                y: 12,
                toJSON: () => ({}),
            });
            btn.setPointerCapture = () => {};
            btn.releasePointerCapture = () => {};
        });

        const makePtr = (type: string, clientX: number, clientY: number) =>
            Object.assign(new Event(type, { bubbles: true, cancelable: true }), { button: 0, pointerId: 2, clientX, clientY });

        // Drag the first tool (`trendline`, center 34) past the third tool (`vline`, center 98).
        initialBtns[0]!.dispatchEvent(makePtr('pointerdown', 34, 26));
        initialBtns[0]!.dispatchEvent(makePtr('pointermove', 110, 26));
        expect(initialBtns[0]!.dataset.dragging).toBe('1');
        initialBtns[0]!.dispatchEvent(makePtr('pointerup', 110, 26));

        const reorderedBtns = [...bar.querySelectorAll<HTMLButtonElement>('.vela-dtb-favbar-btn')];
        expect(reorderedBtns.map((b) => b.dataset.toolType)).toEqual(['hline', 'vline', 'trendline']);
        expect(chart.drawings.favorites()).toEqual(['hline', 'vline', 'trendline']);
        expect(ws.getState().favorites).toEqual(['hline', 'vline', 'trendline']);
        // Dragging to reorder does not accidentally arm the dragged tool.
        expect(chart.drawings.getTool()).toBeNull();
    });
});
