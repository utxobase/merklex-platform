// @vitest-environment jsdom
import { describe, it, expect, vi, beforeAll, afterEach } from 'vitest';

(globalThis as { CSS?: unknown }).CSS ??= { escape: (v: string) => v };
(globalThis as { ResizeObserver?: unknown }).ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
};

import type { OHLCV } from '../src/core/model/ohlcv';
import { DARK_THEME } from '../src/core/theme';
import type { PriceAlertView } from '../src/core/ports/IChartRenderer';
import { SceneGraph } from '../src/renderers/native/core/SceneGraph';
import { CoordinateSystem } from '../src/renderers/native/core/CoordinateSystem';
import { PriceAlertsOverlay } from '../src/renderers/native/chrome/PriceAlertsOverlay';
import { VelaWorkspace } from '../src/workspace/VelaWorkspace';
import {
    addPriceAlert,
    clearPriceAlerts,
    deletePriceAlert,
    isPriceAlertSoundEnabled,
    listPriceAlerts,
    markPriceAlertTriggered,
    onPriceAlertsChange,
    resetPriceAlertSoundForTests,
    setPriceAlertSoundEnabled,
    updatePriceAlertPrice,
} from '../src/widget/price-alerts';

beforeAll(() => {
    Element.prototype.animate ??= (() => ({ cancel() {}, finish() {}, addEventListener() {} })) as unknown as Element['animate'];
});

const disposers: Array<() => void> = [];
afterEach(() => {
    for (const off of disposers.splice(0)) off();
    clearPriceAlerts();
    resetPriceAlertSoundForTests();
    if (typeof localStorage !== 'undefined' && typeof localStorage.clear === 'function') localStorage.clear();
    document.body.replaceChildren();
    vi.restoreAllMocks();
});

function pointerEvt(type: string, init: { clientX?: number; clientY?: number; button?: number; pointerId?: number } = {}): PointerEvent {
    if (typeof PointerEvent !== 'undefined') {
        return new PointerEvent(type, {
            bubbles: true,
            cancelable: true,
            clientX: init.clientX ?? 0,
            clientY: init.clientY ?? 0,
            button: init.button ?? 0,
            pointerId: init.pointerId ?? 1,
        });
    }
    const ev = new MouseEvent(type, {
        bubbles: true,
        cancelable: true,
        clientX: init.clientX ?? 0,
        clientY: init.clientY ?? 0,
        button: init.button ?? 0,
    });
    Object.defineProperty(ev, 'pointerId', { value: init.pointerId ?? 1 });
    return ev as unknown as PointerEvent;
}

function setupOverlay(initial: PriceAlertView[] = []) {
    const plot = document.createElement('div');
    plot.getBoundingClientRect = () => ({ left: 0, top: 0, right: 560, bottom: 400, width: 560, height: 400, x: 0, y: 0, toJSON: () => ({}) });
    document.body.append(plot);

    const coords = new CoordinateSystem();
    coords.setSize(500, 400, 1);
    coords.setBars(Array.from({ length: 20 }, (_, i) => 1_700_000_000_000 + i * 60_000));

    const scene = new SceneGraph();
    const price = scene.ensurePane('price', 'price', 0, 3);
    price.bounds = { top: 0, height: 400 };
    price.scale = { min: 100, max: 200 }; // Y=0 => 200, Y=200 => 150, Y=400 => 100

    const calls = {
        add: [] as number[],
        move: [] as Array<{ id: string; price: number }>,
        del: [] as string[],
        picking: [] as boolean[],
    };

    const overlay = new PriceAlertsOverlay(plot, DARK_THEME, {
        onAdd: (p) => calls.add.push(p),
        onMove: (id, p) => calls.move.push({ id, price: p }),
        onDelete: (id) => calls.del.push(id),
        onPickChange: (on) => calls.picking.push(on),
    });
    overlay.setAlerts(initial);
    overlay.render(scene, coords, 60);
    disposers.push(() => overlay.destroy());
    return { plot, coords, scene, overlay, calls };
}

describe('price-alerts store', () => {
    it('adds, updates price, marks triggered, deletes, and notifies subscribers', () => {
        let changeCount = 0;
        const off = onPriceAlertsChange(() => {
            changeCount++;
        });
        disposers.push(off);

        const a = addPriceAlert('BTCUSDT', 50_000);
        expect(listPriceAlerts('BTCUSDT')).toHaveLength(1);
        expect(a.triggered).toBeUndefined();

        markPriceAlertTriggered(a.id);
        expect(listPriceAlerts('BTCUSDT')[0]!.triggered).toBe(true);

        // Moving resets triggered so the relocated alert arms again
        const moved = updatePriceAlertPrice(a.id, 52_500);
        expect(moved?.price).toBe(52_500);
        expect(moved?.triggered).toBe(false);

        deletePriceAlert(a.id);
        expect(listPriceAlerts('BTCUSDT')).toHaveLength(0);
        expect(changeCount).toBe(4);
    });
});

describe('PriceAlertsOverlay', () => {
    it('shows the `+` button only near or on the price scale and renders it with a transparent background', () => {
        const { plot, calls } = setupOverlay();
        const plus = plot.querySelector<HTMLButtonElement>('.vela-pa-plus')!;
        expect(plus).not.toBeNull();
        expect(plus.hidden).toBe(true);

        const css = document.getElementById('vela-price-alerts-overlay')?.textContent ?? '';
        expect(css).toMatch(/\.vela-pa-plus\s*\{[^}]*background:\s*transparent;/);
        expect(css).toMatch(/\.vela-pa-plus\s*\{[^}]*color:\s*var\(--vela-accent\);/);

        // Hovering over the main canvas stays clean (hidden)
        plot.dispatchEvent(pointerEvt('pointermove', { clientX: 250, clientY: 200 }));
        expect(plus.hidden).toBe(true);

        // Moving near the price-scale seam (x >= 460 for dataW = 500) reveals `+`
        plot.dispatchEvent(pointerEvt('pointermove', { clientX: 475, clientY: 200 }));
        expect(plus.hidden).toBe(false);

        // Hover on the price scale column (x=520 is inside 500 + 60, y=200 => midpoint price 150)
        plot.dispatchEvent(pointerEvt('pointermove', { clientX: 520, clientY: 200 }));
        expect(plus.hidden).toBe(false);
        expect(plus.style.top).toBe('190px');
        expect(plus.style.left).toBe('490px');

        plus.click();
        expect(calls.add).toHaveLength(1);
        expect(calls.add[0]).toBeCloseTo(150, 5);

        plot.dispatchEvent(pointerEvt('pointerleave'));
        expect(plus.hidden).toBe(true);
    });

    it('hides the `+` button while loading or when bars are empty and stacks below loading overlays', () => {
        const { plot, overlay, scene, coords } = setupOverlay();
        const layer = plot.querySelector<HTMLDivElement>('.vela-pa-layer')!;
        const plus = plot.querySelector<HTMLButtonElement>('.vela-pa-plus')!;

        expect(Number(layer.style.zIndex)).toBeLessThan(40);

        // Reveal `+` near the price scale
        plot.dispatchEvent(pointerEvt('pointermove', { clientX: 485, clientY: 200 }));
        expect(plus.hidden).toBe(false);

        // Loading starts -> `+` hides immediately even without a pointerleave
        overlay.setLoading(true);
        expect(plus.hidden).toBe(true);
        plot.dispatchEvent(pointerEvt('pointermove', { clientX: 485, clientY: 220 }));
        expect(plus.hidden).toBe(true);

        // Bars cleared (`barCount === 0`) -> `+` stays hidden even once loading flag clears
        overlay.setLoading(false);
        coords.setBars([]);
        overlay.render(scene, coords, 60);
        plot.dispatchEvent(pointerEvt('pointermove', { clientX: 485, clientY: 200 }));
        expect(plus.hidden).toBe(true);
    });

    it('supports canvas pick mode with dotted preview line and click placement', () => {
        const { plot, overlay, calls } = setupOverlay();
        const preview = plot.querySelector<HTMLDivElement>('.vela-pa-preview')!;
        const plus = plot.querySelector<HTMLButtonElement>('.vela-pa-plus')!;

        overlay.setPicking(true);
        expect(overlay.isPicking).toBe(true);
        expect(calls.picking).toEqual([true]);

        // Moving cursor over canvas (y=100 => price 175) updates preview line and hides `+`
        plot.dispatchEvent(pointerEvt('pointermove', { clientX: 250, clientY: 100 }));
        expect(preview.hidden).toBe(false);
        expect(preview.style.top).toBe('100px');
        expect(preview.textContent).toContain('175');
        expect(plus.hidden).toBe(true);

        // Clicking places the alert and exits pick mode
        expect(overlay.handlePickClick(100)).toBe(true);
        expect(overlay.isPicking).toBe(false);
        expect(calls.add).toHaveLength(1);
        expect(calls.add[0]).toBeCloseTo(175, 5);
        expect(preview.hidden).toBe(true);
    });

    it('renders active alerts with dotted line, Price Alert label, price chip, and delete button', () => {
        const { plot, calls } = setupOverlay([{ id: 'pa-1', price: 125 }]);
        const row = plot.querySelector<HTMLDivElement>('.vela-pa-row[data-alert-id="pa-1"]')!;
        const chip = plot.querySelector<HTMLDivElement>('.vela-pa-chip')!;
        const del = plot.querySelector<HTMLButtonElement>('.vela-pa-del')!;
        const pill = plot.querySelector<HTMLDivElement>('.vela-pa-pill')!;

        expect(row).not.toBeNull();
        expect(row.hidden).toBe(false);
        // price 125 on [100, 200] over 400px => y = 300
        expect(row.style.top).toBe('300px');
        expect(pill.textContent).toContain('Price Alert');
        expect(pill.textContent).toContain('125');
        expect(chip.textContent).toContain('125');

        // Delete button removes without triggering drag
        del.click();
        expect(calls.del).toEqual(['pa-1']);
        expect(calls.move).toHaveLength(0);
    });

    it('allows dragging a price alert line vertically to update the alert price', () => {
        const { plot, calls } = setupOverlay([{ id: 'pa-drag', price: 150 }]);
        const row = plot.querySelector<HTMLDivElement>('.vela-pa-row[data-alert-id="pa-drag"]')!;
        expect(row.style.top).toBe('200px');

        row.dispatchEvent(pointerEvt('pointerdown', { clientX: 120, clientY: 200, pointerId: 7 }));
        // Drag up to y=100 => price 175
        row.dispatchEvent(pointerEvt('pointermove', { clientX: 120, clientY: 100, pointerId: 7 }));
        expect(row.style.top).toBe('100px');

        row.dispatchEvent(pointerEvt('pointerup', { clientX: 120, clientY: 100, pointerId: 7 }));
        expect(calls.move).toHaveLength(1);
        expect(calls.move[0]!.id).toBe('pa-drag');
        expect(calls.move[0]!.price).toBeCloseTo(175, 5);
    });
});

describe('VelaWorkspace price alerts integration', () => {
    it('picks, displays, triggers on bar crossing, and deletes price alerts', async () => {
        const host = document.createElement('div');
        document.body.append(host);
        let pushLiveBar: ((bar: OHLCV) => void) | null = null;

        const ws = new VelaWorkspace(host, {
            layout: '1',
            layoutMode: 'desktop',
            symbol: 'mock:BTCUSDT',
            timeframe: '60',
            providers: {
                mock: () => ({
                    async getBars() {
                        return [
                            { time: 1_700_000_000_000, open: 95, high: 99, low: 94, close: 98, volume: 10 },
                            { time: 1_700_003_600_000, open: 98, high: 99.5, low: 97, close: 99, volume: 10 },
                        ];
                    },
                    subscribe(_sym, _tf, cb) {
                        pushLiveBar = cb;
                        return () => {
                            pushLiveBar = null;
                        };
                    },
                }),
            },
            live: true,
        });
        disposers.push(() => ws.destroy());
        await ws.active.chart.ready();

        // Add alert via store -> projected onto active chart's PriceAlertsOverlay
        const alert = addPriceAlert('mock:BTCUSDT', 105);
        expect(host.querySelector('.vela-pa-row[data-alert-id="' + alert.id + '"]')).not.toBeNull();

        // Stream a bar that leaves price below 105 first (sets baseline)
        const emitBar = pushLiveBar as ((bar: OHLCV) => void) | null;
        emitBar?.({ time: 1_700_007_200_000, open: 99, high: 101, low: 98, close: 100, volume: 5 });
        expect(listPriceAlerts('mock:BTCUSDT')[0]!.triggered).toBeUndefined();

        // Stream a crossing bar -> triggers alert and updates topbar bell badge
        emitBar?.({ time: 1_700_010_800_000, open: 100, high: 107, low: 100, close: 106, volume: 8 });
        expect(listPriceAlerts('mock:BTCUSDT')[0]!.triggered).toBe(true);
        const bellBtn = host.querySelector<HTMLButtonElement>('.vela-widget-alerts')!;
        const bellBadge = bellBtn.querySelector<HTMLElement>('.vela-alerts-badge');
        expect(bellBadge?.textContent).toBe('1');
        expect(bellBadge?.style.display).not.toBe('none');

        // Alerts menu lists "Pick price alert on canvas"
        bellBtn.click();
        expect(host.textContent).toContain('Pick price alert on canvas');

        // Clicking delete button on the alert row removes it from store & DOM
        const delBtn = host.querySelector<HTMLButtonElement>('.vela-pa-del')!;
        delBtn.click();
        expect(listPriceAlerts('mock:BTCUSDT')).toHaveLength(0);
        expect(host.querySelector('.vela-pa-row')).toBeNull();
    });

    it('rings via Web Audio when crossing an unmuted alert and respects on/off sound toggles', async () => {
        const oscCalls: number[] = [];
        const FakeAudioContext = class {
            state = 'running';
            currentTime = 0;
            destination = {};
            createOscillator() {
                return {
                    type: 'sine',
                    frequency: { setValueAtTime: (freq: number) => oscCalls.push(freq) },
                    connect: () => {},
                    start: () => {},
                    stop: () => {},
                };
            }
            createGain() {
                return {
                    gain: { setValueAtTime: () => {}, exponentialRampToValueAtTime: () => {} },
                    connect: () => {},
                };
            }
        };
        vi.stubGlobal('AudioContext', FakeAudioContext);

        const host = document.createElement('div');
        document.body.append(host);
        let pushLiveBar: ((bar: OHLCV) => void) | null = null;
        const ws = new VelaWorkspace(host, {
            layout: '1',
            layoutMode: 'desktop',
            symbol: 'mock:BTCUSDT',
            timeframe: '60',
            providers: {
                mock: () => ({
                    async getBars() {
                        return [{ time: 1_700_000_000_000, open: 95, high: 99, low: 94, close: 98, volume: 10 }];
                    },
                    subscribe(_sym, _tf, cb) {
                        pushLiveBar = cb;
                        return () => {
                            pushLiveBar = null;
                        };
                    },
                }),
            },
            live: true,
        });
        disposers.push(() => ws.destroy());
        await ws.active.chart.ready();

        const emit = pushLiveBar as ((bar: OHLCV) => void) | null;
        const a1 = addPriceAlert('mock:BTCUSDT', 105);
        const a2 = addPriceAlert('mock:BTCUSDT', 115);

        // Baseline bar
        emit?.({ time: 1_700_003_600_000, open: 98, high: 100, low: 97, close: 99, volume: 5 });

        // Toggle sound off on a2 directly via pill button
        const soundBtn2 = host.querySelector<HTMLButtonElement>(`.vela-pa-row[data-alert-id="${a2.id}"] .vela-pa-sound`)!;
        expect(soundBtn2.dataset.sound).toBe('1');
        soundBtn2.click();
        expect(soundBtn2.dataset.sound).toBe('0');
        expect(listPriceAlerts('mock:BTCUSDT').find((x) => x.id === a2.id)?.sound).toBe(false);

        // Crossing a1 (sound on) plays the dual-tone ring
        emit?.({ time: 1_700_007_200_000, open: 99, high: 108, low: 99, close: 107, volume: 5 });
        expect(oscCalls).toEqual([880, 1174.66]);

        // Crossing muted a2 stays silent
        emit?.({ time: 1_700_010_800_000, open: 107, high: 118, low: 107, close: 117, volume: 5 });
        expect(oscCalls).toHaveLength(2);

        // Global toggle in Alerts bell menu flips global sound state
        const settled = (): Promise<void> => new Promise((r) => setTimeout(r, 50));
        host.querySelector<HTMLButtonElement>('.vela-widget-alerts')!.click();
        await settled();
        const toggleRow = [...host.querySelectorAll<HTMLElement>('[data-slot~="dropdown-menu-item"]')].find((el) =>
            el.textContent?.includes('Alert sound: On'),
        )!;
        expect(toggleRow).not.toBeNull();
        toggleRow.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientX: 10, clientY: 10 }));
        await settled();
        toggleRow.click();
        await settled();
        expect(isPriceAlertSoundEnabled()).toBe(false);
        expect(host.querySelector<HTMLButtonElement>(`.vela-pa-row[data-alert-id="${a1.id}"] .vela-pa-sound`)!.dataset.sound).toBe('0');
        setPriceAlertSoundEnabled(true);
    });
});
