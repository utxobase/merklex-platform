// @vitest-environment jsdom
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

(globalThis as { CSS?: unknown }).CSS ??= { escape: (v: string) => v };
(globalThis as { ResizeObserver?: unknown }).ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
};

import { MEDUSA_DRAW_ACTION_ID, registerMedusaDraw } from '../src/widget/medusa-draw';
import { VelaWorkspace } from '../src/workspace/VelaWorkspace';

function makeMemoryStorage(): Storage {
    const map = new Map<string, string>();
    return {
        get length() {
            return map.size;
        },
        clear() {
            map.clear();
        },
        getItem(k: string) {
            return map.has(k) ? map.get(k)! : null;
        },
        key(index: number) {
            return [...map.keys()][index] ?? null;
        },
        removeItem(k: string) {
            map.delete(k);
        },
        setItem(k: string, v: string) {
            map.set(k, String(v));
        },
    };
}

beforeAll(() => {
    Element.prototype.animate ??= (() => ({ cancel() {}, finish() {}, addEventListener() {} })) as unknown as Element['animate'];
});

beforeEach(() => {
    vi.stubGlobal('localStorage', makeMemoryStorage());
});

const disposers: Array<() => void> = [];
afterEach(() => {
    for (const off of disposers.splice(0)) off();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    document.body.replaceChildren();
    document.head.replaceChildren();
});

describe('Medusa alternating right-toolbar easter egg', () => {
    it('alternates one by one between cube dissolve and smooth step-by-step drawing on clicks', async () => {
        disposers.push(registerMedusaDraw({ durationMs: 4200 }));
        const host = document.createElement('div');
        document.body.append(host);
        const ws = new VelaWorkspace(host, {
            layout: '1',
            layoutMode: 'desktop',
            sidebar: true,
            symbol: 'mock:BTCUSDT',
            providers: { mock: () => ({ getBars: async () => [] }) },
        });
        disposers.push(() => ws.destroy());
        await ws.cells()[0]!.chart.ready();

        const root = host.querySelector<HTMLElement>('.vela-workspace')!;
        const getBtn = () => root.querySelector<HTMLButtonElement>(`.vela-sidebar-btn[data-id="${MEDUSA_DRAW_ACTION_ID}"]`);

        expect(getBtn()).not.toBeNull();
        expect(getBtn()!.dataset.active).toBe('');
        expect(root.querySelector('.vela-medusa-easter-egg')).toBeNull();
        expect(root.querySelector('.vela-medusa-draw')).toBeNull();

        vi.useFakeTimers();

        // Click 1 -> cube dissolve popup (never mixed with draw)
        getBtn()!.click();
        expect(getBtn()!.dataset.active).toBe('1');
        const cubePopup = root.querySelector<HTMLElement>('.vela-medusa-easter-egg')!;
        expect(cubePopup).not.toBeNull();
        expect(root.querySelector('.vela-medusa-draw')).toBeNull();
        expect(cubePopup.querySelectorAll('.vela-medusa-cube')).toHaveLength(36);

        vi.advanceTimersByTime(4250);
        expect(root.querySelector('.vela-medusa-easter-egg')).toBeNull();
        expect(getBtn()!.dataset.active).toBe('');

        // Click 2 -> smooth step-by-step drawing overlay (never mixed with cube)
        getBtn()!.click();
        expect(getBtn()!.dataset.active).toBe('1');
        const drawOverlay = root.querySelector<HTMLElement>('.vela-medusa-draw')!;
        expect(drawOverlay).not.toBeNull();
        expect(root.querySelector('.vela-medusa-easter-egg')).toBeNull();
        expect(drawOverlay.getAttribute('aria-hidden')).toBe('true');
        expect(drawOverlay.style.pointerEvents).toBe('none');

        const stage = drawOverlay.querySelector<HTMLElement>('.vela-medusa-draw-stage')!;
        expect(stage.style.background).toBe('transparent');
        expect(stage.style.borderStyle).toBe('none');
        expect(stage.querySelector('.vela-medusa-draw-image')?.getAttribute('href')).toMatch(/^data:image\/png;base64,/);
        expect(stage.querySelectorAll('.vela-medusa-draw-maskpath')).toHaveLength(11);
        expect(stage.querySelectorAll('.vela-medusa-draw-trace')).toHaveLength(11);
        expect(stage.querySelector('.vela-medusa-draw-fill')).not.toBeNull();

        vi.advanceTimersByTime(4350);
        expect(root.querySelector('.vela-medusa-draw')).toBeNull();
        expect(getBtn()!.dataset.active).toBe('');

        // Click 3 -> contour outline + wave fill overlay (never mixed with cube or draw)
        getBtn()!.click();
        expect(getBtn()!.dataset.active).toBe('1');
        const outlineOverlay = root.querySelector<HTMLElement>('.vela-medusa-outline')!;
        expect(outlineOverlay).not.toBeNull();
        expect(root.querySelector('.vela-medusa-easter-egg')).toBeNull();
        expect(root.querySelector('.vela-medusa-draw')).toBeNull();
        expect(outlineOverlay.querySelector('.vela-medusa-outline-canvas')).not.toBeNull();
        expect(outlineOverlay.querySelector('.vela-medusa-outline-pct')).not.toBeNull();

        vi.advanceTimersByTime(4350);
        expect(root.querySelector('.vela-medusa-outline')).toBeNull();
        expect(getBtn()!.dataset.active).toBe('');

        // Click 4 -> back to cube dissolve cleanly; clicking while active dismisses early
        getBtn()!.click();
        expect(root.querySelector('.vela-medusa-easter-egg')).not.toBeNull();
        expect(root.querySelector('.vela-medusa-draw')).toBeNull();
        expect(root.querySelector('.vela-medusa-outline')).toBeNull();
        getBtn()!.click();
        expect(root.querySelector('.vela-medusa-easter-egg')).toBeNull();
        expect(getBtn()!.dataset.active).toBe('');
    }, 15_000);
});
