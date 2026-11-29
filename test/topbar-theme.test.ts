// @vitest-environment jsdom
import { describe, it, expect, beforeAll, afterEach } from 'vitest';

(globalThis as { CSS?: unknown }).CSS ??= { escape: (v: string) => v };
(globalThis as { ResizeObserver?: unknown }).ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
};

import { BLACK_THEME, DARK_THEME, LIGHT_THEME, resolveTheme, themeIdOf } from '../src/core/theme';
import { TOPBAR_BUILTIN_IDS, TOPBAR_DEFAULT_RIGHT } from '../src/widget/topbar-composition';
import { VelaWorkspace } from '../src/workspace/VelaWorkspace';

beforeAll(() => {
    Element.prototype.animate ??= (() => ({ cancel() {}, finish() {}, addEventListener() {} })) as unknown as Element['animate'];
});

const disposers: Array<() => void> = [];
afterEach(() => {
    for (const off of disposers.splice(0)) off();
    document.body.replaceChildren();
});

describe('BLACK_THEME and theme resolution', () => {
    it('resolves black, dark, and light built-in themes and derives theme ids', () => {
        expect(BLACK_THEME.background).toBe('#000000');
        expect(resolveTheme('black')).toBe(BLACK_THEME);
        expect(resolveTheme('light')).toBe(LIGHT_THEME);
        expect(resolveTheme('dark')).toBe(DARK_THEME);

        expect(themeIdOf('black')).toBe('black');
        expect(themeIdOf(BLACK_THEME)).toBe('black');
        expect(themeIdOf(LIGHT_THEME)).toBe('light');
        expect(themeIdOf(DARK_THEME)).toBe('dark');
    });

    it('includes theme in TOPBAR_BUILTIN_IDS and TOPBAR_DEFAULT_RIGHT', () => {
        expect(TOPBAR_BUILTIN_IDS).toContain('theme');
        expect(TOPBAR_DEFAULT_RIGHT).toContain('theme');
    });
});

describe('Upper toolbar theme switcher', () => {
    it('shows Light, Dark (Black), and Dark options and switches workspace theme', async () => {
        const host = document.createElement('div');
        document.body.append(host);
        const ws = new VelaWorkspace(host, {
            layout: '1',
            layoutMode: 'desktop',
            theme: 'dark',
        });
        disposers.push(() => ws.destroy());

        const themeBtn = host.querySelector<HTMLButtonElement>('.vela-widget-theme')!;
        expect(themeBtn).not.toBeNull();
        expect(themeBtn.dataset.theme).toBe('dark');

        const seenThemes: string[] = [];
        ws.active.chart.on('theme:changed', (t) => seenThemes.push(t.background));

        const settled = (): Promise<void> => new Promise((r) => setTimeout(r, 50));
        const pickMenuItem = async (row: HTMLElement): Promise<void> => {
            const ev = typeof PointerEvent !== 'undefined'
                ? new PointerEvent('pointermove', { bubbles: true, pointerType: 'mouse', clientX: 10, clientY: 10 })
                : new MouseEvent('pointermove', { bubbles: true, clientX: 10, clientY: 10 });
            row.dispatchEvent(ev);
            await settled();
            row.click();
            await settled();
        };

        // Open upper toolbar theme menu
        themeBtn.click();
        await settled();

        const items = [...host.querySelectorAll<HTMLElement>('[data-slot~="dropdown-menu-item"]')];
        const menuText = host.textContent ?? '';
        expect(menuText).toContain('Light');
        expect(menuText).toContain('Dark (Black)');

        // Pick Light theme
        const lightRow = items.find((el) => el.textContent?.trim() === 'Light')!;
        expect(lightRow).toBeDefined();
        await pickMenuItem(lightRow);
        expect(themeBtn.dataset.theme).toBe('light');
        expect(seenThemes).toContain('#ffffff');

        // Re-open menu and pick Dark (Black)
        themeBtn.click();
        await settled();
        const itemsAfter = [...host.querySelectorAll<HTMLElement>('[data-slot~="dropdown-menu-item"]')];
        const blackRow = itemsAfter.find((el) => el.textContent?.includes('Dark (Black)'))!;
        expect(blackRow).toBeDefined();
        await pickMenuItem(blackRow);
        expect(themeBtn.dataset.theme).toBe('black');
        expect(seenThemes).toContain('#000000');

        // Programmatic setTheme syncs back to topbar button state
        ws.setTheme('light');
        expect(themeBtn.dataset.theme).toBe('light');
        ws.setTheme('black');
        expect(themeBtn.dataset.theme).toBe('black');
    });
});

describe('Favorited chart styles on upper toolbar', () => {
    it('keeps favorited chart styles on the toolbar and removes via right-click context menu', async () => {
        const host = document.createElement('div');
        document.body.append(host);
        const ws = new VelaWorkspace(host, {
            layout: '1',
            layoutMode: 'desktop',
            priceStyle: 'candles',
        });
        disposers.push(() => ws.destroy());

        const settled = (): Promise<void> => new Promise((r) => setTimeout(r, 50));
        const chips = () => [...host.querySelectorAll<HTMLButtonElement>('.vela-widget-style-chip')];

        expect(chips()).toHaveLength(0);

        // Open Chart Style menu and favorite Candles + Line directly via their stars
        const styleCaret = host.querySelector<HTMLButtonElement>('#vela-topbar-style')!;
        styleCaret.click();
        await settled();
        const styleRows = [...host.querySelectorAll<HTMLElement>('[data-slot~="dropdown-menu-item"]')];
        const candlesRow = styleRows.find((r) => r.textContent?.includes('Candles'))!;
        const lineRow = styleRows.find((r) => r.textContent?.includes('Line'))!;
        candlesRow.querySelector<HTMLElement>('[data-slot~="dropdown-menu-star"]')!.click();
        lineRow.querySelector<HTMLElement>('[data-slot~="dropdown-menu-star"]')!.click();
        await settled();
        // Close menu
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        await settled();

        expect(chips().map((b) => b.dataset.style)).toEqual(['line', 'candles']);
        expect(chips().find((b) => b.dataset.style === 'candles')?.dataset.current).toBe('1');

        // Clicking a favorited chip switches chart price style
        chips().find((b) => b.dataset.style === 'line')!.click();
        expect(ws.active.chart.renderer.get('priceStyle')).toBe('line');
        expect(chips().find((b) => b.dataset.style === 'line')?.dataset.current).toBe('1');

        // Right-clicking a favorited chip shows "Remove from top toolbar" and unstars it
        const candlesChip = chips().find((b) => b.dataset.style === 'candles')!;
        const ev = new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 20, clientY: 20 });
        candlesChip.dispatchEvent(ev);
        await settled();

        const removeItem = [...host.querySelectorAll<HTMLElement>('[data-slot~="dropdown-menu-item"]')].find((el) =>
            el.textContent?.includes('Remove from top toolbar'),
        )!;
        expect(removeItem).toBeDefined();
        const pm = typeof PointerEvent !== 'undefined'
            ? new PointerEvent('pointermove', { bubbles: true, pointerType: 'mouse', clientX: 20, clientY: 20 })
            : new MouseEvent('pointermove', { bubbles: true, clientX: 20, clientY: 20 });
        removeItem.dispatchEvent(pm);
        await settled();
        removeItem.click();
        await settled();

        expect(chips().map((b) => b.dataset.style)).toEqual(['line']);
    });
});
