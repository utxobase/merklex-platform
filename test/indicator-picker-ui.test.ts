// @vitest-environment jsdom
// Indicators command-palette dialog: top search bar + slot counter, centered pill filter
// tabs (All / Built-in / Mine / Favorites), two-pane list + inspector card, and favorites state.
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

(globalThis as { CSS?: unknown }).CSS ??= { escape: (v: string) => v };
(globalThis as { ResizeObserver?: unknown }).ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
};

import { IndicatorPicker, type IndicatorRow } from '../src/widget/indicator-picker';

beforeAll(() => {
    Element.prototype.animate ??= (() => ({ cancel() {}, finish() {}, addEventListener() {} })) as unknown as Element['animate'];
});

afterEach(() => {
    try {
        localStorage?.clear?.();
    } catch {
        /* ignore in mock storage */
    }
    document.body.replaceChildren();
    document.head.replaceChildren();
});

describe('IndicatorPicker command palette UI', () => {
    it('renders tabs, split inspector pane, active pill status, and favorites filtering', async () => {
        const host = document.createElement('div');
        document.body.append(host);

        const lib: IndicatorRow[] = [
            { name: 'Relative Strength Index', native: true, category: 'Oscillators' },
            {
                name: 'Supertrend Indicator',
                language: 'pine',
                category: 'Communities',
                community: true,
                author: 'KivancOzbilgic',
                description: 'ATR-based trend-following indicator.',
            },
            { name: '@user/order-blocks', language: 'pine', category: 'My Scripts', removable: true },
        ];
        const onChart: IndicatorRow[] = [];
        const onAdd = vi.fn((idx: number) => onChart.push(lib[idx]!));
        const onRemove = vi.fn((idx: number) => onChart.splice(idx, 1));

        const picker = new IndicatorPicker({
            host,
            library: () => lib,
            onChart: () => onChart,
            onAdd,
            onRemove,
        });
        picker.open();
        await new Promise((r) => setTimeout(r, 20));

        // Command palette controls exist: floating search row separated from body card, slot pill, tabs, left list, right detail pane
        const dialogBody = host.querySelector('[data-slot="dialog-body"]')!;
        const searchRow = host.querySelector('.vela-ip-searchrow')!;
        const bodyCard = host.querySelector('.vela-ip-body')!;
        expect(searchRow.parentElement).toBe(dialogBody);
        expect(bodyCard.parentElement).toBe(dialogBody);
        expect(bodyCard.contains(searchRow)).toBe(false);
        expect(bodyCard.querySelector('.vela-ip-tabs')).not.toBeNull();
        expect(bodyCard.querySelector('.vela-ip-detail')).not.toBeNull();
        expect(host.querySelector('.vela-ip-search')).not.toBeNull();
        expect(host.querySelector('.vela-ip-slotpill')!.textContent).toBe('0 active');
        expect(host.querySelectorAll('.vela-ip-tabs [data-slot="tabs-trigger"]')).toHaveLength(5);
        expect(host.querySelector('.vela-ip-detail')!.textContent).toContain('Information');
        expect(host.querySelector('.vela-ip-detail')!.textContent).toContain('Merkle');
        expect(host.querySelector('.vela-ip-detail')!.textContent).not.toContain('Vela');

        // Starring via row star button favorites without calling onAdd
        expect(host.querySelectorAll<HTMLButtonElement>('.vela-ip-row[data-library] .vela-ip-star')).toHaveLength(3);
        host.querySelectorAll<HTMLButtonElement>('.vela-ip-row[data-library] .vela-ip-star')[0]!.click();
        expect(onAdd).toHaveBeenCalledTimes(0);
        expect(host.querySelectorAll<HTMLButtonElement>('.vela-ip-row[data-library] .vela-ip-star')[0]!.dataset.active).toBe('1');

        // Separate Communities section header exists in All tab alongside Built-in / My Scripts.
        const groups = [...host.querySelectorAll<HTMLElement>('.vela-ip-group')].map((g) => g.textContent);
        expect(groups).toContain('Communities');

        // Communities tab isolates community scripts and shows Community source + author in inspector.
        const communitiesTab = [...host.querySelectorAll<HTMLButtonElement>('.vela-ip-tabs [data-slot="tabs-trigger"]')].find(
            (b) => b.textContent === 'Communities',
        )!;
        communitiesTab.dispatchEvent(new Event('pointerdown', { bubbles: true }));
        communitiesTab.click();
        await new Promise((r) => setTimeout(r, 15));
        const commRows = [...host.querySelectorAll<HTMLElement>('.vela-ip-row[data-library]')];
        expect(commRows).toHaveLength(1);
        expect(commRows[0]!.querySelector('.vela-ip-name')!.textContent).toBe('Supertrend Indicator');
        expect(host.querySelector('.vela-ip-detail')!.textContent).toContain('Community');
        expect(host.querySelector('.vela-ip-detail')!.textContent).toContain('KivancOzbilgic');

        // Back to All tab, clicking user script row adds it and updates badge + detail card
        const allTab = [...host.querySelectorAll<HTMLButtonElement>('.vela-ip-tabs [data-slot="tabs-trigger"]')].find(
            (b) => b.textContent === 'All',
        )!;
        allTab.dispatchEvent(new Event('pointerdown', { bubbles: true }));
        allTab.click();
        await new Promise((r) => setTimeout(r, 15));
        const libRows = [...host.querySelectorAll<HTMLElement>('.vela-ip-row[data-library]')];
        expect(libRows).toHaveLength(3);
        libRows[2]!.click();
        expect(onAdd).toHaveBeenCalledWith(2);
        expect(host.querySelector('.vela-ip-slotpill')!.textContent).toBe('1 active');
        expect(host.querySelector('.vela-ip-dmainbtn')!.textContent).toBe('Added');

        // Unstar first item via row star, then star selected item in detail card -> Favorites shows only @user/order-blocks
        host.querySelectorAll<HTMLButtonElement>('.vela-ip-row[data-library] .vela-ip-star')[0]!.click();
        host.querySelector<HTMLButtonElement>('.vela-ip-diconbtn[aria-label="Toggle favorite"]')!.click();
        const favTab = [...host.querySelectorAll<HTMLButtonElement>('.vela-ip-tabs [data-slot="tabs-trigger"]')].find(
            (b) => b.textContent === 'Favorites',
        )!;
        favTab.dispatchEvent(new Event('pointerdown', { bubbles: true }));
        favTab.focus();
        favTab.click();
        await new Promise((r) => setTimeout(r, 15));
        const favRows = [...host.querySelectorAll<HTMLElement>('.vela-ip-row[data-library]')];
        expect(favRows).toHaveLength(1);
        expect(favRows[0]!.querySelector('.vela-ip-name')!.textContent).toBe('@user/order-blocks');

        picker.destroy();
    });
});
