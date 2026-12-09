// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

(globalThis as { CSS?: unknown }).CSS ??= { escape: (v: string) => v };
(globalThis as { ResizeObserver?: unknown }).ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
};

import { CHRISTMAS_SNOW_ACTION_ID, isChristmasSeason, registerChristmasSnow } from '../src/widget/christmas-snow';
import { VelaWorkspace } from '../src/workspace/VelaWorkspace';

beforeAll(() => {
    Element.prototype.animate ??= (() => ({ cancel() {}, finish() {}, addEventListener() {} })) as unknown as Element['animate'];
});

const disposers: Array<() => void> = [];
afterEach(() => {
    for (const off of disposers.splice(0)) off();
    document.body.replaceChildren();
    vi.restoreAllMocks();
});

describe('Christmas snow right-toolbar easter egg', () => {
    it('matches December 1st through December 31st inclusively', () => {
        expect(isChristmasSeason(new Date(2026, 10, 30, 23, 59))).toBe(false);
        expect(isChristmasSeason(new Date(2026, 11, 1, 0, 0))).toBe(true);
        expect(isChristmasSeason(new Date(2026, 11, 15, 12, 0))).toBe(true);
        expect(isChristmasSeason(new Date(2026, 11, 31, 23, 59))).toBe(true);
        expect(isChristmasSeason(new Date(2027, 0, 1, 0, 0))).toBe(false);
    });

    it('auto-activates snow across the terminal during December and lets the snowflake icon toggle it', () => {
        disposers.push(registerChristmasSnow({ now: () => new Date(2026, 11, 9, 12, 0) }));
        const host = document.createElement('div');
        document.body.append(host);
        const ws = new VelaWorkspace(host, { layout: '1', layoutMode: 'desktop', sidebar: true });
        disposers.push(() => ws.destroy());

        const root = host.querySelector<HTMLElement>('.vela-workspace')!;
        const getBtn = () => root.querySelector<HTMLButtonElement>(`.vela-sidebar-btn[data-id="${CHRISTMAS_SNOW_ACTION_ID}"]`)!;
        expect(getBtn()).not.toBeNull();
        expect(getBtn().dataset.active).toBe('1');

        const canvas = root.querySelector<HTMLCanvasElement>('.vela-christmas-snow')!;
        expect(canvas).not.toBeNull();
        expect(canvas.getAttribute('aria-hidden')).toBe('true');
        expect(canvas.style.pointerEvents).toBe('none');

        // Toggle off via right toolbar button (re-query because sidebar.refresh() rebuilds buttons)
        getBtn().click();
        expect(getBtn().dataset.active).toBe('');
        expect(root.querySelector('.vela-christmas-snow')).toBeNull();

        // Toggle back on via right toolbar button
        getBtn().click();
        expect(getBtn().dataset.active).toBe('1');
        expect(root.querySelector('.vela-christmas-snow')).not.toBeNull();

        ws.destroy();
        expect(root.querySelector('.vela-christmas-snow')).toBeNull();
    }, 15_000);

    it('starts inactive outside December while still letting users toggle snow on manually', () => {
        disposers.push(registerChristmasSnow({ now: () => new Date(2026, 6, 15, 12, 0) }));
        const host = document.createElement('div');
        document.body.append(host);
        const ws = new VelaWorkspace(host, { layout: '1', layoutMode: 'desktop', sidebar: true });
        disposers.push(() => ws.destroy());

        const root = host.querySelector<HTMLElement>('.vela-workspace')!;
        const getBtn = () => root.querySelector<HTMLButtonElement>(`.vela-sidebar-btn[data-id="${CHRISTMAS_SNOW_ACTION_ID}"]`)!;
        expect(getBtn()).not.toBeNull();
        expect(getBtn().dataset.active).toBe('');
        expect(root.querySelector('.vela-christmas-snow')).toBeNull();

        getBtn().click();
        expect(getBtn().dataset.active).toBe('1');
        expect(root.querySelector('.vela-christmas-snow')).not.toBeNull();
    }, 15_000);
});
