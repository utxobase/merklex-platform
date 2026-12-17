// @vitest-environment jsdom
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

(globalThis as { CSS?: unknown }).CSS ??= { escape: (v: string) => v };
(globalThis as { ResizeObserver?: unknown }).ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
};

import { getEasterBunnyEnabled, reloadEasterBunnyEnabled, setEasterBunnyEnabled } from '../src/ui/easterBunnyPrefs';
import { EASTER_BUNNY_ACTION_ID, registerEasterBunny } from '../src/widget/easter-bunny';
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
    reloadEasterBunnyEnabled();
});

const disposers: Array<() => void> = [];
afterEach(() => {
    for (const off of disposers.splice(0)) off();
    setEasterBunnyEnabled(true);
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    document.body.replaceChildren();
    document.head.replaceChildren();
});

describe('Easter Bunny right-toolbar easter egg and settings toggle', () => {
    it('defaults to enabled, persists changes, and reloads cleanly', () => {
        expect(getEasterBunnyEnabled()).toBe(true);
        expect(setEasterBunnyEnabled(false)).toBe(false);
        expect(reloadEasterBunnyEnabled()).toBe(false);
        expect(setEasterBunnyEnabled(true)).toBe(true);
        expect(reloadEasterBunnyEnabled()).toBe(true);
    });

    it('renders on the right toolbar and toggles the non-blocking Easter Bunny celebration', async () => {
        disposers.push(registerEasterBunny());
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
        const getBtn = () => root.querySelector<HTMLButtonElement>(`.vela-sidebar-btn[data-id="${EASTER_BUNNY_ACTION_ID}"]`);

        expect(getBtn()).not.toBeNull();
        expect(getBtn()!.dataset.active).toBe('');
        expect(root.querySelector('.vela-easter-bunny')).toBeNull();

        // Click right-toolbar button to trigger/toggle Easter Bunny overlay on.
        getBtn()!.click();
        expect(getBtn()!.dataset.active).toBe('1');
        const overlay = root.querySelector<HTMLCanvasElement>('.vela-easter-bunny')!;
        expect(overlay).not.toBeNull();
        expect(overlay.getAttribute('aria-hidden')).toBe('true');
        expect(overlay.style.pointerEvents).toBe('none');
        expect(root.querySelector('.vela-bunny-startup')).not.toBeNull();

        // Click again to turn overlay off.
        getBtn()!.click();
        expect(getBtn()!.dataset.active).toBe('');
        expect(root.querySelector('.vela-easter-bunny')).toBeNull();
    }, 15_000);

    it('exposes Canvas Settings toggle to turn Easter Bunny off and back on live', async () => {
        disposers.push(registerEasterBunny());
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
        const getBtn = () => root.querySelector<HTMLButtonElement>(`.vela-sidebar-btn[data-id="${EASTER_BUNNY_ACTION_ID}"]`);
        expect(getBtn()).not.toBeNull();

        // Activate Easter Bunny overlay first so we also prove toggling off in Settings cleans it up.
        getBtn()!.click();
        expect(root.querySelector('.vela-easter-bunny')).not.toBeNull();

        // Open Canvas Settings dialog and toggle Easter Bunny off.
        ws.cells()[0]!.chart.renderer.openSettings('Canvas');
        await new Promise((r) => setTimeout(r, 0));

        const dialog = root.querySelector<HTMLElement>('[data-slot="dialog"]') ?? root;
        const paneHost = dialog.querySelector<HTMLElement>('.vela-sd-pane')!;
        expect(paneHost.textContent ?? '').toContain('Easter eggs');
        expect(paneHost.textContent ?? '').toContain('Easter Bunny');

        const toggleRow = [...paneHost.querySelectorAll<HTMLElement>('.vela-sd-bool')].find((el) =>
            (el.textContent ?? '').includes('Easter Bunny'),
        )!;
        const checkbox = toggleRow.querySelector<HTMLInputElement>('input[type="checkbox"]')!;
        expect(checkbox.checked).toBe(true);

        checkbox.click();
        expect(checkbox.checked).toBe(false);
        expect(getEasterBunnyEnabled()).toBe(false);
        expect(getBtn()).toBeNull();
        expect(root.querySelector('.vela-easter-bunny')).toBeNull();

        // Subsequent chart mount does not play startup bunny animation while toggled off.
        const host2 = document.createElement('div');
        document.body.append(host2);
        const ws2 = new VelaWorkspace(host2, {
            layout: '1',
            layoutMode: 'desktop',
            sidebar: true,
            symbol: 'mock:ETHUSDT',
            providers: { mock: () => ({ getBars: async () => [] }) },
        });
        disposers.push(() => ws2.destroy());
        await ws2.cells()[0]!.chart.ready();
        const root2 = host2.querySelector<HTMLElement>('.vela-workspace')!;
        expect(root2.querySelector('.vela-bunny-startup')).toBeNull();
        expect(root2.querySelector(`.vela-sidebar-btn[data-id="${EASTER_BUNNY_ACTION_ID}"]`)).toBeNull();

        // Toggle back on in Settings -> right-toolbar button immediately reappears.
        checkbox.click();
        expect(checkbox.checked).toBe(true);
        expect(getEasterBunnyEnabled()).toBe(true);
        expect(getBtn()).not.toBeNull();
        expect(root2.querySelector(`.vela-sidebar-btn[data-id="${EASTER_BUNNY_ACTION_ID}"]`)).not.toBeNull();
    }, 20_000);
});
