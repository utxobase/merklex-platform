// @vitest-environment jsdom
// Drag-and-drop icon/tool reordering across the right sidebar, left drawing toolbar, and
// upper topbar (with timeframes excluded from dragging), plus localStorage persistence.
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

(globalThis as { CSS?: unknown }).CSS ??= { escape: (v: string) => v };
(globalThis as { ResizeObserver?: unknown }).ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
};

import { VelaWorkspace } from '../src/workspace/VelaWorkspace';
import { registerSidePanel } from '../src/widget/contributions';
import { getToolbarDragEnabled, reloadToolbarDragEnabled, setToolbarDragEnabled } from '../src/ui/dragReorder';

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

function makePtr(type: string, clientX: number, clientY: number): Event {
    return Object.assign(new Event(type, { bubbles: true, cancelable: true }), {
        button: 0,
        pointerId: 7,
        clientX,
        clientY,
    });
}

function mockVerticalRects(els: readonly HTMLElement[], startY = 10, height = 40, gap = 10): void {
    const step = height + gap;
    els.forEach((el, idx) => {
        const top = startY + idx * step;
        el.getBoundingClientRect = () => ({
            left: 0,
            top,
            right: 40,
            bottom: top + height,
            width: 40,
            height,
            x: 0,
            y: top,
            toJSON: () => ({}),
        });
    });
}

function mockHorizontalRects(els: readonly HTMLElement[], startX = 12, width = 60, gap = 8): void {
    const step = width + gap;
    els.forEach((el, idx) => {
        const left = startX + idx * step;
        el.getBoundingClientRect = () => ({
            left,
            top: 4,
            right: left + width,
            bottom: 36,
            width,
            height: 32,
            x: left,
            y: 4,
            toJSON: () => ({}),
        });
    });
}

beforeAll(() => {
    Element.prototype.animate ??= (() => ({ cancel() {}, finish() {}, addEventListener() {} })) as unknown as Element['animate'];
});

beforeEach(() => {
    vi.stubGlobal('localStorage', makeMemoryStorage());
    reloadToolbarDragEnabled();
});

const disposers: Array<() => void> = [];
afterEach(() => {
    for (const off of disposers.splice(0)) off();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    setToolbarDragEnabled(true);
    document.body.replaceChildren();
    document.head.replaceChildren();
});

function mountDesktop(): { ws: VelaWorkspace; root: HTMLElement } {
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
    return { ws, root: host.querySelector<HTMLElement>('.vela-workspace')! };
}

describe('toolbar drag-and-drop reordering', () => {
    it('reorders right sidebar icons inside and across sections and persists order across reloads', () => {
        for (const [idx, id] of ['p1', 'p2', 'p3'].entries()) {
            disposers.push(
                registerSidePanel({
                    id,
                    title: id.toUpperCase(),
                    icon: 'list',
                    order: idx + 1,
                    mount: () => ({}),
                }),
            );
        }

        const { ws, root } = mountDesktop();
        const sidebar = root.querySelector<HTMLElement>('.vela-sidebar')!;
        const topSection = sidebar.querySelector<HTMLElement>('[data-section="top"]')!;
        const bottomSection = sidebar.querySelector<HTMLElement>('[data-section="bottom"]')!;

        const topBtns = [...topSection.querySelectorAll<HTMLButtonElement>('.vela-sidebar-btn')];
        expect(topBtns.map((b) => b.dataset.id)).toEqual(['p1', 'p2', 'p3']);

        const bottomBtns = [...bottomSection.querySelectorAll<HTMLButtonElement>('.vela-sidebar-btn')];
        expect(bottomBtns.map((b) => b.dataset.id)).toEqual(['objects', 'dataWindow', 'deleteDrawings']);

        // Position top buttons vertically (0..140) and bottom buttons lower (500..640).
        mockVerticalRects(topBtns, 8, 40, 10);
        topSection.getBoundingClientRect = () => ({ left: 0, top: 8, right: 52, bottom: 158, width: 52, height: 150, x: 0, y: 8, toJSON: () => ({}) });
        mockVerticalRects(bottomBtns, 500, 40, 10);
        bottomSection.getBoundingClientRect = () => ({ left: 0, top: 500, right: 52, bottom: 650, width: 52, height: 150, x: 0, y: 500, toJSON: () => ({}) });

        // Drag p1 below p3 inside the top section.
        topBtns[0]!.dispatchEvent(makePtr('pointerdown', 26, 28));
        document.dispatchEvent(makePtr('pointermove', 26, 150));
        expect(topBtns[0]!.dataset.dragging).toBe('1');
        document.dispatchEvent(makePtr('pointerup', 26, 150));
        // Trailing click after a drag must not open p1's side panel.
        topBtns[0]!.click();
        expect(ws.getState().panels?.open).toBeFalsy();

        expect([...topSection.querySelectorAll<HTMLElement>('.vela-sidebar-btn')].map((b) => b.dataset.id)).toEqual([
            'p2',
            'p3',
            'p1',
        ]);

        // Re-mock rects and drag deleteDrawings above objects in the bottom section.
        const updatedBottom = [...bottomSection.querySelectorAll<HTMLElement>('.vela-sidebar-btn')];
        mockVerticalRects(updatedBottom, 500, 40, 10);
        updatedBottom[2]!.dispatchEvent(makePtr('pointerdown', 26, 620));
        document.dispatchEvent(makePtr('pointermove', 26, 505));
        document.dispatchEvent(makePtr('pointerup', 26, 505));

        expect([...bottomSection.querySelectorAll<HTMLElement>('.vela-sidebar-btn')].map((b) => b.dataset.id)).toEqual([
            'deleteDrawings',
            'objects',
            'dataWindow',
        ]);

        // Fresh workspace mount loads persisted sidebar order from localStorage.
        const second = mountDesktop();
        expect(
            [...second.root.querySelectorAll<HTMLElement>('.vela-sidebar [data-section="top"] .vela-sidebar-btn')].map(
                (b) => b.dataset.id,
            ),
        ).toEqual(['p2', 'p3', 'p1']);
        expect(
            [...second.root.querySelectorAll<HTMLElement>('.vela-sidebar [data-section="bottom"] .vela-sidebar-btn')].map(
                (b) => b.dataset.id,
            ),
        ).toEqual(['deleteDrawings', 'objects', 'dataWindow']);
    });

    it('reorders left drawing toolbar icons without arming tools, keeps collapse pinned, and persists order', () => {
        const { ws, root } = mountDesktop();
        const chart = ws.cell('c1')!.chart;
        const dtb = root.querySelector<HTMLElement>('.vela-dtb')!;

        const initial = [...dtb.querySelectorAll<HTMLElement>('[data-dtb-item-id]')];
        const initialIds = initial.map((el) => el.dataset.dtbItemId!);
        expect(initialIds[0]).toBe('cursor');
        expect(initialIds.some((id) => id.startsWith('group:'))).toBe(true);
        expect(dtb.lastElementChild?.classList.contains('vela-dtb-collapse')).toBe(true);

        mockVerticalRects(initial, 6, 40, 4);

        // First drawing group (index 1) dragged down past the second drawing group (index 2).
        const firstGroupEl = initial[1]!;
        const firstGroupId = firstGroupEl.dataset.dtbItemId!;
        const secondGroupId = initial[2]!.dataset.dtbItemId!;
        const iconTarget = firstGroupEl.querySelector<HTMLElement>('.vela-dtb-icon') ?? firstGroupEl;

        iconTarget.dispatchEvent(makePtr('pointerdown', 26, 70));
        document.dispatchEvent(makePtr('pointermove', 26, 130));
        expect(firstGroupEl.dataset.dragging).toBe('1');
        document.dispatchEvent(makePtr('pointerup', 26, 130));
        iconTarget.click();
        expect(chart.drawings.getTool()).toBeNull();

        const afterGroupMove = [...dtb.querySelectorAll<HTMLElement>('[data-dtb-item-id]')].map(
            (el) => el.dataset.dtbItemId!,
        );
        expect(afterGroupMove[1]).toBe(secondGroupId);
        expect(afterGroupMove[2]).toBe(firstGroupId);
        expect(dtb.lastElementChild?.classList.contains('vela-dtb-collapse')).toBe(true);

        // Dragging via the small flyout arrow does not initiate toolbar item reordering.
        const cellWithArrow = dtb.querySelector<HTMLElement>('[data-dtb-item-id] .vela-dtb-arrow');
        if (cellWithArrow) {
            const ownerCell = cellWithArrow.closest<HTMLElement>('[data-dtb-item-id]')!;
            mockVerticalRects([...dtb.querySelectorAll<HTMLElement>('[data-dtb-item-id]')], 6, 40, 4);
            cellWithArrow.dispatchEvent(makePtr('pointerdown', 46, 70));
            document.dispatchEvent(makePtr('pointermove', 46, 150));
            expect(ownerCell.dataset.dragging).toBeUndefined();
            document.dispatchEvent(makePtr('pointerup', 46, 150));
        }

        // Reload workspace -> persists left drawing toolbar order.
        const second = mountDesktop();
        const reloadedDtb = second.root.querySelector<HTMLElement>('.vela-dtb')!;
        const reloadedIds = [...reloadedDtb.querySelectorAll<HTMLElement>('[data-dtb-item-id]')].map(
            (el) => el.dataset.dtbItemId!,
        );
        expect(reloadedIds).toEqual(afterGroupMove);
    });

    it('reorders upper topbar tools while keeping timeframes fixed and non-draggable', () => {
        const { root } = mountDesktop();
        const topbar = root.querySelector<HTMLElement>('.vela-widget-topbar')!;
        const rightContainer = topbar.querySelector<HTMLElement>('.vela-topbar-right')!;

        const leftTools = (): HTMLElement[] =>
            [...topbar.children].filter(
                (el): el is HTMLElement =>
                    el instanceof HTMLElement &&
                    (typeof el.dataset.topbarId === 'string' || el.dataset.topbarFixed === '1'),
            );
        const rightTools = (): HTMLElement[] =>
            [...rightContainer.children].filter(
                (el): el is HTMLElement => el instanceof HTMLElement && typeof el.dataset.topbarId === 'string',
            );

        const initLeft = leftTools();
        const initLeftKeys = initLeft.map((el) => el.dataset.topbarId ?? (el.dataset.topbarFixed ? 'timeframes' : ''));
        expect(initLeftKeys.slice(0, 6)).toEqual(['symbol', 'timeframes', 'style', 'layout', 'indicators', 'replay']);

        // Timeframes must NOT initiate dragging when dragged.
        const tfEl = topbar.querySelector<HTMLElement>('[data-topbar-fixed="1"]')!;
        const tfCaret = tfEl.querySelector<HTMLElement>('.vela-widget-tf-caret')!;
        mockHorizontalRects(initLeft, 10, 70, 8);
        rightContainer.getBoundingClientRect = () => ({ left: 900, top: 4, right: 1260, bottom: 36, width: 360, height: 32, x: 900, y: 4, toJSON: () => ({}) });

        tfCaret.dispatchEvent(makePtr('pointerdown', 120, 20));
        document.dispatchEvent(makePtr('pointermove', 260, 20));
        expect(tfEl.dataset.dragging).toBeUndefined();
        document.dispatchEvent(makePtr('pointerup', 260, 20));

        // Drag Indicators (index 4 -> left 322, center 357) before Style (index 2 -> center 201) -> Timeframes stays fixed at index 1!
        const styleEl = topbar.querySelector<HTMLElement>('[data-topbar-id="style"]')!;
        const indicatorsEl = topbar.querySelector<HTMLElement>('[data-topbar-id="indicators"]')!;
        indicatorsEl.dispatchEvent(makePtr('pointerdown', 357, 20));
        document.dispatchEvent(makePtr('pointermove', 175, 20));
        expect(indicatorsEl.dataset.dragging).toBe('1');
        document.dispatchEvent(makePtr('pointerup', 175, 20));

        const afterLeft = leftTools().map((el) => el.dataset.topbarId ?? (el.dataset.topbarFixed ? 'timeframes' : ''));
        expect(afterLeft.slice(0, 6)).toEqual(['symbol', 'timeframes', 'indicators', 'style', 'layout', 'replay']);
        expect(styleEl.dataset.dragging).toBeUndefined();

        // Drag Fullscreen before Theme on the right side.
        const initRight = rightTools();
        mockHorizontalRects(initRight, 900, 34, 6);
        const fsEl = rightContainer.querySelector<HTMLElement>('[data-topbar-id="fullscreen"]')!;
        const themeIdx = initRight.findIndex((el) => el.dataset.topbarId === 'theme');
        const fsIdx = initRight.indexOf(fsEl);
        expect(fsIdx).toBeGreaterThan(themeIdx);

        fsEl.dispatchEvent(makePtr('pointerdown', 900 + fsIdx * 40 + 17, 20));
        document.dispatchEvent(makePtr('pointermove', 900 + themeIdx * 40 - 4, 20));
        expect(fsEl.dataset.dragging).toBe('1');
        document.dispatchEvent(makePtr('pointerup', 900 + themeIdx * 40 - 4, 20));

        const afterRight = rightTools().map((el) => el.dataset.topbarId!);
        expect(afterRight.indexOf('fullscreen')).toBeLessThan(afterRight.indexOf('theme'));

        // Remount workspace and verify both left and right topbar order persisted.
        const second = mountDesktop();
        const topbar2 = second.root.querySelector<HTMLElement>('.vela-widget-topbar')!;
        const right2 = topbar2.querySelector<HTMLElement>('.vela-topbar-right')!;
        const reloadedLeft = [...topbar2.children]
            .filter(
                (el): el is HTMLElement =>
                    el instanceof HTMLElement &&
                    (typeof el.dataset.topbarId === 'string' || el.dataset.topbarFixed === '1'),
            )
            .map((el) => el.dataset.topbarId ?? 'timeframes');
        const reloadedRight = [...right2.children]
            .filter((el): el is HTMLElement => el instanceof HTMLElement && typeof el.dataset.topbarId === 'string')
            .map((el) => el.dataset.topbarId!);

        expect(reloadedLeft.slice(0, 6)).toEqual(['symbol', 'timeframes', 'indicators', 'style', 'layout', 'replay']);
        expect(reloadedRight.indexOf('fullscreen')).toBeLessThan(reloadedRight.indexOf('theme'));
    });

    it('exposes a Canvas Settings toggle to turn movable toolbar icons off and back on', async () => {
        for (const [idx, id] of ['p1', 'p2'].entries()) {
            disposers.push(
                registerSidePanel({
                    id,
                    title: id.toUpperCase(),
                    icon: 'list',
                    order: idx + 1,
                    mount: () => ({}),
                }),
            );
        }

        const { ws, root } = mountDesktop();
        await ws.cells()[0]!.chart.ready();

        expect(getToolbarDragEnabled()).toBe(true);

        // Open main Canvas Settings dialog and verify the toggle exists and defaults to checked.
        ws.cells()[0]!.chart.renderer.openSettings('Canvas');
        await new Promise((r) => setTimeout(r, 0));

        const dialog = root.querySelector<HTMLElement>('[data-slot="dialog"]') ?? root;
        const paneHost = dialog.querySelector<HTMLElement>('.vela-sd-pane')!;
        expect(paneHost).not.toBeNull();
        expect(paneHost.textContent ?? '').toContain('Toolbars');
        expect(paneHost.textContent ?? '').toContain('Movable toolbar icons');

        const toggleRow = [...paneHost.querySelectorAll<HTMLElement>('.vela-sd-bool')].find((el) =>
            (el.textContent ?? '').includes('Movable toolbar icons'),
        )!;
        const checkbox = toggleRow.querySelector<HTMLInputElement>('input[type="checkbox"]')!;
        expect(checkbox).not.toBeNull();
        expect(checkbox.checked).toBe(true);

        // Turn movable icons OFF via Canvas Settings.
        checkbox.click();
        expect(checkbox.checked).toBe(false);
        expect(getToolbarDragEnabled()).toBe(false);
        expect(reloadToolbarDragEnabled()).toBe(false);

        const topbar = root.querySelector<HTMLElement>('.vela-widget-topbar')!;
        const sidebar = root.querySelector<HTMLElement>('.vela-sidebar')!;
        const dtb = root.querySelector<HTMLElement>('.vela-dtb')!;
        expect(topbar.dataset.toolbarMovable).toBe('0');
        expect(sidebar.dataset.toolbarMovable).toBe('0');
        expect(dtb.dataset.toolbarMovable).toBe('0');

        // Attempt drag on sidebar while disabled -> order does not change.
        const sideBtnsBefore = [...sidebar.querySelectorAll<HTMLElement>('.vela-sidebar-section[data-section="top"] .vela-sidebar-btn[data-id]')];
        const sideIdsBefore = sideBtnsBefore.map((b) => b.dataset.id!);
        mockVerticalRects(sideBtnsBefore, 10, 40, 8);
        sideBtnsBefore[0]!.dispatchEvent(makePtr('pointerdown', 20, 30));
        document.dispatchEvent(makePtr('pointermove', 20, 95));
        expect(sideBtnsBefore[0]!.dataset.dragging).toBeUndefined();
        document.dispatchEvent(makePtr('pointerup', 20, 95));
        expect(
            [...sidebar.querySelectorAll<HTMLElement>('.vela-sidebar-section[data-section="top"] .vela-sidebar-btn[data-id]')].map((b) => b.dataset.id!),
        ).toEqual(sideIdsBefore);

        // Attempt drag on left drawing toolbar while disabled -> order does not change.
        const dtbItemsBefore = [...dtb.querySelectorAll<HTMLElement>('[data-dtb-item-id]')];
        const dtbIdsBefore = dtbItemsBefore.map((el) => el.dataset.dtbItemId!);
        mockVerticalRects(dtbItemsBefore, 6, 40, 4);
        dtbItemsBefore[1]!.dispatchEvent(makePtr('pointerdown', 26, 70));
        document.dispatchEvent(makePtr('pointermove', 26, 130));
        expect(dtbItemsBefore[1]!.dataset.dragging).toBeUndefined();
        document.dispatchEvent(makePtr('pointerup', 26, 130));
        expect([...dtb.querySelectorAll<HTMLElement>('[data-dtb-item-id]')].map((el) => el.dataset.dtbItemId!)).toEqual(dtbIdsBefore);

        // Attempt drag on upper topbar while disabled -> order does not change.
        const topLeftBefore = [...topbar.children].filter(
            (el): el is HTMLElement =>
                el instanceof HTMLElement && (typeof el.dataset.topbarId === 'string' || el.dataset.topbarFixed === '1'),
        );
        const topLeftIdsBefore = topLeftBefore.map((el) => el.dataset.topbarId ?? 'timeframes');
        mockHorizontalRects(topLeftBefore, 10, 70, 8);
        const indEl = topbar.querySelector<HTMLElement>('[data-topbar-id="indicators"]')!;
        indEl.dispatchEvent(makePtr('pointerdown', 357, 20));
        document.dispatchEvent(makePtr('pointermove', 175, 20));
        expect(indEl.dataset.dragging).toBeUndefined();
        document.dispatchEvent(makePtr('pointerup', 175, 20));
        expect(
            [...topbar.children]
                .filter(
                    (el): el is HTMLElement =>
                        el instanceof HTMLElement && (typeof el.dataset.topbarId === 'string' || el.dataset.topbarFixed === '1'),
                )
                .map((el) => el.dataset.topbarId ?? 'timeframes'),
        ).toEqual(topLeftIdsBefore);

        // Persistence across workspace reload remains OFF until turned back ON.
        const second = mountDesktop();
        expect(second.root.querySelector<HTMLElement>('.vela-widget-topbar')!.dataset.toolbarMovable).toBe('0');

        // Turn movable icons back ON via Canvas Settings -> dragging works immediately again.
        checkbox.click();
        expect(checkbox.checked).toBe(true);
        expect(getToolbarDragEnabled()).toBe(true);
        expect(topbar.dataset.toolbarMovable).toBe('1');
        expect(sidebar.dataset.toolbarMovable).toBe('1');
        expect(dtb.dataset.toolbarMovable).toBe('1');

        mockVerticalRects(sideBtnsBefore, 10, 40, 8);
        sideBtnsBefore[0]!.dispatchEvent(makePtr('pointerdown', 20, 30));
        document.dispatchEvent(makePtr('pointermove', 20, 95));
        expect(sideBtnsBefore[0]!.dataset.dragging).toBe('1');
        document.dispatchEvent(makePtr('pointerup', 20, 95));
        const sideIdsAfter = [...sidebar.querySelectorAll<HTMLElement>('.vela-sidebar-section[data-section="top"] .vela-sidebar-btn[data-id]')].map(
            (b) => b.dataset.id!,
        );
        expect(sideIdsAfter[0]).toBe(sideIdsBefore[1]);
        expect(sideIdsAfter[1]).toBe(sideIdsBefore[0]);
    });
});
